const express = require('express');
const router = express.Router();
const multer = require('multer');
const rateLimit = require('express-rate-limit');
const { LandingPage, Partner, Citizen, sequelize } = require('../models');
const { authenticate } = require('../middleware/auth');
const { validateCedula } = require('../utils/cedula');
const { slugify, paginate, buildPaginationMeta } = require('../utils/helpers');
const { Op } = require('sequelize');
const landingCors = require('../middleware/landingCors');
const padronClient = require('../services/padronClient');
const imageStorage = require('../services/imageStorage');
const kyc = require('../services/kyc');

// Multer en memoria para las fotos de cedula (no toca disco; los buffers van a S3 + OCR).
const cedulaUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024 }, // 8MB por imagen
  fileFilter: (req, file, cb) => {
    const ok = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(file.mimetype);
    cb(ok ? null : new Error('Solo se permiten imagenes JPG/PNG/WEBP'), ok);
  }
}).fields([{ name: 'cedula_front', maxCount: 1 }, { name: 'cedula_back', maxCount: 1 }]);

// Rate limit para los endpoints publicos del landing (anti-enumeracion del padron).
const landingPublicLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: parseInt(process.env.LANDING_PUBLIC_RATE || '20', 10),
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Demasiadas peticiones, espera un momento' }
});

// Aplica el mapeo write[] (nombre externo -> campo del sistema). Sin mapeo, usa los
// nombres del sistema directamente. 'additional:<clave>' va a additional_data.
function applyWriteMapping(mapping, body) {
  const out = { additional_data: {} };
  const writes = (mapping && Array.isArray(mapping.write)) ? mapping.write : [];
  const setField = (sysField, val) => {
    if (val === undefined || val === null) return;
    if (sysField.startsWith('additional:')) out.additional_data[sysField.slice(11)] = val;
    else out[sysField] = val;
  };
  if (writes.length) {
    for (const w of writes) {
      if (!w || !w.system_field) continue;
      const val = body[w.external_name] !== undefined ? body[w.external_name] : body[w.system_field];
      setField(w.system_field, val);
    }
  } else {
    ['cedula', 'full_name', 'last_name', 'email', 'phone', 'province', 'birth_date', 'gender']
      .forEach((f) => setField(f, body[f]));
  }
  return out;
}

// GET / - Listar landing pages con paginacion y filtros
router.get('/', authenticate, async (req, res) => {
  try {
    const { page = 1, limit = 20, partner_id, active } = req.query;
    const where = {};

    if (partner_id) where.partner_id = partner_id;
    if (active !== undefined) where.active = active === 'true';

    const { count, rows } = await LandingPage.findAndCountAll({
      where,
      ...paginate({}, { page, limit }),
      include: [{ model: Partner, attributes: ['id', 'company_name'] }],
      order: [['createdAt', 'DESC']]
    });

    res.json({
      data: rows,
      pagination: buildPaginationMeta(count, page, limit)
    });
  } catch (err) {
    console.error('Error al listar landing pages:', err);
    res.status(500).json({ error: 'Error al obtener las landing pages' });
  }
});

// GET /:slug - Obtener landing page por slug (PUBLICO - sin auth)
router.get('/:slug', async (req, res) => {
  try {
    const { slug } = req.params;

    const landingPage = await LandingPage.findOne({
      where: { slug, active: true },
      include: [{ model: Partner, attributes: ['id', 'company_name'] }]
    });

    if (!landingPage) {
      return res.status(404).json({ error: 'Landing page no encontrada' });
    }

    // Incrementar total_visits
    await landingPage.increment('total_visits');

    res.json({ data: landingPage });
  } catch (err) {
    console.error('Error al obtener landing page:', err);
    res.status(500).json({ error: 'Error al obtener la landing page' });
  }
});

// Validaciones helpers para landing_type
function validateLandingTypeFields(body) {
  const { landing_type, custom_html, external_url } = body;
  if (landing_type === 'custom_html') {
    if (!custom_html || typeof custom_html !== 'string' || custom_html.trim().length === 0) {
      return 'custom_html es requerido cuando landing_type=custom_html';
    }
    if (custom_html.length > 5 * 1024 * 1024) {
      return 'custom_html excede el limite de 5MB';
    }
  }
  if (landing_type === 'external_url') {
    if (!external_url || typeof external_url !== 'string') {
      return 'external_url es requerido cuando landing_type=external_url';
    }
    try {
      const u = new URL(external_url);
      if (u.protocol !== 'http:' && u.protocol !== 'https:') {
        return 'external_url debe usar http o https';
      }
    } catch (e) {
      return 'external_url no es una URL valida';
    }
  }
  return null;
}

// POST / - Crear landing page
router.post('/', authenticate, async (req, res) => {
  try {
    const {
      title, description, partner_id, logo_url, primary_color,
      secondary_color, background_url, welcome_text, additional_questions,
      requires_email, phone_required, location_required,
      landing_type, custom_html, external_url, field_mapping, allowed_origins
    } = req.body;

    if (!title || !partner_id) {
      return res.status(400).json({ error: 'Titulo y partner_id son requeridos' });
    }

    // Validar campos segun tipo
    const typeErr = validateLandingTypeFields(req.body);
    if (typeErr) return res.status(422).json({ error: typeErr });

    // Verificar que el partner existe
    const partner = await Partner.findByPk(partner_id);
    if (!partner) {
      return res.status(404).json({ error: 'Partner no encontrado' });
    }

    // Verificar limite de landing pages del partner
    const currentCount = await LandingPage.count({ where: { partner_id } });
    if (currentCount >= partner.max_landing_pages) {
      return res.status(403).json({
        error: `El partner ha alcanzado su limite maximo de ${partner.max_landing_pages} landing pages`
      });
    }

    // Generar slug unico a partir del titulo (o usar el provisto en body si es valido)
    let slug = req.body.slug ? slugify(req.body.slug) : slugify(title);
    const existingSlug = await LandingPage.findOne({ where: { slug } });
    if (existingSlug) {
      slug = `${slug}-${Date.now()}`;
    }

    const landingPage = await LandingPage.create({
      slug,
      title,
      description,
      partner_id,
      logo_url,
      primary_color,
      secondary_color,
      background_url,
      welcome_text,
      additional_questions,
      requires_email,
      phone_required,
      location_required,
      landing_type: landing_type || 'template',
      custom_html: landing_type === 'custom_html' ? custom_html : null,
      external_url: landing_type === 'external_url' ? external_url : null,
      field_mapping: field_mapping || null,
      allowed_origins: allowed_origins || null
    });

    res.status(201).json({
      message: 'Landing page creada exitosamente',
      data: landingPage
    });
  } catch (err) {
    console.error('Error al crear landing page:', err);
    res.status(500).json({ error: 'Error al crear la landing page' });
  }
});

// PUT /:id - Actualizar landing page
router.put('/:id', authenticate, async (req, res) => {
  try {
    const landingPage = await LandingPage.findByPk(req.params.id);
    if (!landingPage) {
      return res.status(404).json({ error: 'Landing page no encontrada' });
    }

    // Validar campos segun tipo
    const typeErr = validateLandingTypeFields(req.body);
    if (typeErr) return res.status(422).json({ error: typeErr });

    const {
      title, description, logo_url, primary_color, secondary_color,
      background_url, welcome_text, additional_questions, active,
      requires_email, phone_required, location_required,
      landing_type, custom_html, external_url, field_mapping, allowed_origins
    } = req.body;

    // Si cambia el titulo, regenerar slug
    const updateData = {
      title, description, logo_url, primary_color, secondary_color,
      background_url, welcome_text, additional_questions, active,
      requires_email, phone_required, location_required
    };

    if (landing_type !== undefined) {
      updateData.landing_type = landing_type;
      // Limpiar campos de los otros modos cuando se cambia
      updateData.custom_html = landing_type === 'custom_html' ? custom_html : null;
      updateData.external_url = landing_type === 'external_url' ? external_url : null;
    }
    if (field_mapping !== undefined) updateData.field_mapping = field_mapping;
    if (allowed_origins !== undefined) updateData.allowed_origins = allowed_origins;

    if (title && title !== landingPage.title) {
      let newSlug = slugify(title);
      const existingSlug = await LandingPage.findOne({
        where: { slug: newSlug, id: { [Op.ne]: landingPage.id } }
      });
      if (existingSlug) {
        newSlug = `${newSlug}-${Date.now()}`;
      }
      updateData.slug = newSlug;
    }

    await landingPage.update(updateData);

    res.json({
      message: 'Landing page actualizada exitosamente',
      data: landingPage
    });
  } catch (err) {
    console.error('Error al actualizar landing page:', err);
    res.status(500).json({ error: 'Error al actualizar la landing page' });
  }
});

// DELETE /:id - Eliminar landing page
router.delete('/:id', authenticate, async (req, res) => {
  try {
    const landingPage = await LandingPage.findByPk(req.params.id);
    if (!landingPage) {
      return res.status(404).json({ error: 'Landing page no encontrada' });
    }

    await landingPage.destroy();

    res.json({ message: 'Landing page eliminada exitosamente' });
  } catch (err) {
    console.error('Error al eliminar landing page:', err);
    res.status(500).json({ error: 'Error al eliminar la landing page' });
  }
});

// GET /:slug/config - Config publica para el snippet del landing externo (PUBLICO, CORS).
router.get('/:slug/config', landingCors, (req, res) => {
  const l = req.landing;
  res.json({
    slug: l.slug,
    title: l.title,
    landing_type: l.landing_type,
    field_mapping: l.field_mapping || { write: [], present: [] },
    branding: { primary_color: l.primary_color, secondary_color: l.secondary_color, logo_url: l.logo_url },
    // Obligatorios siempre, por requerimiento de negocio:
    required_fields: ['cedula', 'phone', 'email']
  });
});

// GET /:slug/lookup?cedula= - PRESENTA datos de consulta (padron minimo + estado).
router.get('/:slug/lookup', landingCors, landingPublicLimiter, async (req, res) => {
  const cedula = String(req.query.cedula || '').replace(/\D/g, '');
  if (cedula.length !== 11) {
    return res.status(400).json({ error: 'Error. Cantidad de numeros incompletos.' });
  }

  // Estado de registro
  const existing = await Citizen.findOne({ where: { cedula }, attributes: ['id'] });
  const registered = Boolean(existing);

  // Consulta padron (minimo: solo confirmar nombre; sin colegio/direccion por privacidad).
  let found = false;
  let full_name = null;
  try {
    const c = await padronClient.getCitizen(cedula);
    found = true;
    full_name = ((c.first_name || c.firstName || '') + ' ' + (c.last_name || c.lastName || '')).trim() || null;
  } catch (e) {
    if (e.code === 'PADRON_NOT_CONFIGURED') {
      return res.status(503).json({ error: 'PADRON_UNAVAILABLE', message: 'Padron no disponible' });
    }
    // NotFound u otros -> found queda false (se pedira imagen)
  }

  res.json({ found, registered, full_name, requires_image: !found });
});

// POST /:slug/register - Registrar ciudadano via landing (PUBLICO, CORS).
// Dos caminos:
//   - cedula EN el padron -> JSON, verification_status='verificado_padron'
//   - NO en el padron     -> multipart (cedula_front + cedula_back) -> S3 + OCR -> 'pendiente_revision'
router.post('/:slug/register', landingCors, landingPublicLimiter, cedulaUpload, async (req, res) => {
  try {
    const landing = req.landing;
    const mapped = applyWriteMapping(landing.field_mapping, req.body || {});

    const cedula = String(mapped.cedula || '').replace(/\D/g, '');
    const phone = mapped.phone;
    const email = mapped.email;

    // 1) Validacion: cantidad de digitos
    if (cedula.length !== 11) {
      return res.status(400).json({ error: 'Error. Cantidad de numeros incompletos.' });
    }
    // 2) Obligatorios de negocio: cedula, telefono, correo
    if (!phone || !email) {
      return res.status(400).json({ error: 'Telefono y correo electronico son obligatorios' });
    }
    // 3) Ya registrada?
    const existing = await Citizen.findOne({ where: { cedula } });
    if (existing) {
      return res.status(409).json({ error: 'Esta cedula ya se encuentra registrada' });
    }

    // 4) Consulta autoritativa al padron
    let padron = null;
    try {
      padron = await padronClient.getCitizen(cedula);
    } catch (e) {
      if (e.code === 'PADRON_NOT_CONFIGURED') {
        return res.status(503).json({ error: 'PADRON_UNAVAILABLE', message: 'Padron no disponible, intenta luego' });
      }
      padron = null; // no encontrada -> camino de imagen
    }

    const base = {
      cedula,
      email,
      phone,
      province: mapped.province || (padron && padron.province && (padron.province.name || padron.province)) || null,
      additional_data: mapped.additional_data || {},
      registration_source: 'partner_landing',
      source_landing_id: landing.id,
      source_landing_slug: landing.slug,
      source_partner_id: landing.partner_id,
      registration_ip: req.ip,
      data_consent: true,
      consent_date: new Date()
    };

    let citizen;
    if (padron) {
      // ---- Camino verificado por padron ----
      citizen = await Citizen.create({
        ...base,
        full_name: padron.first_name || padron.firstName || mapped.full_name || 'Ciudadano',
        last_name: padron.last_name || padron.lastName || mapped.last_name || '',
        birth_date: padron.birth_date || padron.birthDate || mapped.birth_date || null,
        gender: padron.sex_type || padron.gender || mapped.gender || null,
        verification_status: 'verificado_padron'
      });
    } else {
      // ---- Camino no-padron: requiere foto frontal + trasera ----
      const front = req.files && req.files.cedula_front && req.files.cedula_front[0];
      const back = req.files && req.files.cedula_back && req.files.cedula_back[0];
      if (!front || !back) {
        return res.status(422).json({
          error: 'CEDULA_IMAGE_REQUIRED',
          message: 'La cedula no aparece en el padron. Sube una foto frontal y trasera de la cedula.'
        });
      }
      if (!imageStorage.isEnabled()) {
        return res.status(503).json({ error: 'STORAGE_UNAVAILABLE', message: 'Almacenamiento de imagenes no disponible' });
      }

      const prefix = `cedulas/${landing.slug}`;
      const frontKey = await imageStorage.putImage(front.buffer, front.mimetype, prefix, 'front');
      const backKey = await imageStorage.putImage(back.buffer, back.mimetype, prefix, 'back');

      // OCR best-effort (Textract). El registro queda PENDIENTE igual; el admin confirma/corrige.
      let ocr = null;
      try {
        ocr = await kyc.ocrCedula(front.buffer);
      } catch (e) {
        ocr = { error: e.message };
      }

      citizen = await Citizen.create({
        ...base,
        full_name: (ocr && ocr.firstName) || mapped.full_name || 'PENDIENTE',
        last_name: (ocr && ocr.lastName) || mapped.last_name || 'REVISION',
        birth_date: (ocr && ocr.birthDate) || mapped.birth_date || null,
        gender: (ocr && ocr.gender) || mapped.gender || null,
        verification_status: 'pendiente_revision',
        cedula_front_url: frontKey,
        cedula_back_url: backKey,
        ocr_data: ocr
      });
    }

    await landing.increment('total_registrations');
    await landing.reload();
    const conversionRate = landing.total_visits > 0
      ? ((landing.total_registrations / landing.total_visits) * 100).toFixed(2)
      : 0;
    await landing.update({ conversion_rate: conversionRate });

    return res.status(201).json({
      message: padron
        ? 'Registro exitoso'
        : 'Registro recibido. Pendiente de validacion por un administrador.',
      data: { citizen_id: citizen.id, verification_status: citizen.verification_status }
    });
  } catch (err) {
    console.error('Error al registrar ciudadano (landing):', err);
    if (err.name === 'SequelizeUniqueConstraintError') {
      return res.status(409).json({ error: 'Esta cedula o email ya se encuentra registrado' });
    }
    return res.status(500).json({ error: 'Error al procesar el registro' });
  }
});

// GET /:id/stats - Estadisticas de la landing page
router.get('/:id/stats', authenticate, async (req, res) => {
  try {
    const landingPage = await LandingPage.findByPk(req.params.id);
    if (!landingPage) {
      return res.status(404).json({ error: 'Landing page no encontrada' });
    }

    // Registros por dia (ultimos 30 dias)
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const registrationsByDay = await Citizen.findAll({
      attributes: [
        [sequelize.fn('DATE', sequelize.col('created_at')), 'date'],
        [sequelize.fn('COUNT', sequelize.col('id')), 'count']
      ],
      where: {
        registration_source: landingPage.title,
        createdAt: { [Op.gte]: thirtyDaysAgo }
      },
      group: [sequelize.fn('DATE', sequelize.col('created_at'))],
      order: [[sequelize.fn('DATE', sequelize.col('created_at')), 'ASC']],
      raw: true
    });

    res.json({
      data: {
        total_visits: landingPage.total_visits,
        total_registrations: landingPage.total_registrations,
        conversion_rate: landingPage.conversion_rate,
        registrations_by_day: registrationsByDay
      }
    });
  } catch (err) {
    console.error('Error al obtener estadisticas:', err);
    res.status(500).json({ error: 'Error al obtener las estadisticas de la landing page' });
  }
});

module.exports = router;
