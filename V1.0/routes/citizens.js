const express = require('express');
const router = express.Router();
const { Op } = require('sequelize');
const { Citizen, BiometricVerification, SocialInfluencer, sequelize } = require('../models');
const { authenticate } = require('../middleware/auth');
const { validateCedula } = require('../utils/cedula');
const { paginate, buildPaginationMeta, getDeviceHash } = require('../utils/helpers');
const padronClient = require('../services/padronClient');

// Optional rate limiter para endpoints publicos (carga si esta instalado)
let publicRegisterLimiter = (req, res, next) => next();
let publicReadLimiter = (req, res, next) => next();
try {
  const rateLimit = require('express-rate-limit');
  publicRegisterLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 5, // 5 registros/min por IP
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'RATE_LIMIT', message: 'Demasiados intentos de registro, espera un minuto' }
  });
  publicReadLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 30,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'RATE_LIMIT', message: 'Demasiadas consultas, espera un minuto' }
  });
} catch (_) {}

// ============================================================
// PHASE 3: ENDPOINTS PUBLICOS (sin auth) - DEBEN IR ANTES de router.use(authenticate)
// ============================================================

/**
 * GET /api/citizens/registration-status/:cedula
 * Verifica si una cedula ya esta registrada (publico, para feedback en wizard).
 * No revela datos personales, solo {exists, has_biometric, source}.
 */
router.get('/registration-status/:cedula', publicReadLimiter, async (req, res) => {
  try {
    const v = validateCedula(req.params.cedula);
    if (!v.valid) return res.status(422).json({ error: 'INVALID_CEDULA', message: v.error });

    const citizen = await Citizen.findOne({
      where: { cedula: v.formatted },
      attributes: ['id', 'biometric_status', 'registration_source', 'active']
    });

    if (!citizen) {
      return res.json({ exists: false });
    }
    return res.json({
      exists: true,
      active: citizen.active,
      has_biometric: citizen.biometric_status === 'VERIFIED',
      biometric_status: citizen.biometric_status,
      registration_source: citizen.registration_source
    });
  } catch (err) {
    console.error('Error en registration-status:', err);
    res.status(500).json({ error: 'Error en consulta' });
  }
});

/**
 * POST /api/citizens/public-register
 * Registro publico desde el landing/wizard. Sin auth, rate-limit 5/min por IP.
 *
 * Pipeline:
 * 1. Valida cedula (Luhn DR)
 * 2. Lookup en padron-api - si no existe, 422
 * 3. Si el ciudadano ya existe en nuestra DB, hace upsert (no rechaza)
 * 4. Si no, crea Citizen con datos del padron + redes sociales + direccion
 * 5. registration_source='public_landing' (o el que venga del body)
 * 6. biometric_status='NONE' por defecto (Phase 4 lo cambia a PENDING)
 */
router.post('/public-register', publicRegisterLimiter, async (req, res) => {
  try {
    const {
      cedula,
      phone,
      email,
      social_media,
      use_alt_address,
      residence_province,
      residence_municipality,
      residence_neighborhood,
      residence_address,
      terms_ok,
      privacy_ok,
      registration_source
    } = req.body || {};

    // Validacion basica
    const cedulaCheck = validateCedula(cedula);
    if (!cedulaCheck.valid) {
      return res.status(422).json({ error: 'INVALID_CEDULA', message: cedulaCheck.error });
    }
    if (!phone || String(phone).trim().length < 7) {
      return res.status(422).json({ error: 'PHONE_REQUIRED', message: 'Telefono requerido' });
    }
    if (!terms_ok || !privacy_ok) {
      return res.status(422).json({ error: 'CONSENT_REQUIRED', message: 'Debes aceptar los terminos y la politica de privacidad' });
    }

    // Lookup en padron
    let padronCitizen;
    try {
      padronCitizen = await padronClient.getCitizen(cedulaCheck.raw || cedulaCheck.formatted.replace(/-/g, ''));
    } catch (err) {
      if (err.code === 'NOT_FOUND' || (err.status === 404)) {
        return res.status(422).json({
          error: 'NOT_IN_PADRON',
          message: 'Esta cedula no se encuentra en el padron electoral'
        });
      }
      console.error('[public-register] padron lookup fallo:', err.message);
      return res.status(503).json({ error: 'PADRON_UNAVAILABLE', message: 'Servicio de padron no disponible' });
    }

    // Validacion de redes sociales (limpia URLs/handles)
    const cleanSocial = {};
    if (social_media && typeof social_media === 'object') {
      const allowedKeys = ['facebook', 'instagram', 'tiktok', 'x', 'twitter', 'whatsapp', 'linkedin', 'youtube'];
      allowedKeys.forEach(k => {
        const val = social_media[k];
        if (val && typeof val === 'string' && val.trim().length > 0 && val.length < 500) {
          cleanSocial[k] = val.trim();
        }
      });
    }

    // Upsert
    let citizen = await Citizen.findOne({ where: { cedula: cedulaCheck.formatted } });
    const isNew = !citizen;

    const baseData = {
      full_name: padronCitizen.first_name || '',
      last_name: padronCitizen.last_name || '',
      birth_date: padronCitizen.birth_date || null,
      gender: padronCitizen.sex_type === 'male' ? 'M' : (padronCitizen.sex_type === 'female' ? 'F' : null),
      email: email || null,
      phone: phone,
      province: use_alt_address ? (residence_province || null) : (padronCitizen.province && padronCitizen.province.name) || null,
      administrative_zone: use_alt_address ? (residence_municipality || null) : null,
      neighborhood: use_alt_address ? (residence_neighborhood || null) : null,
      full_address: use_alt_address ? (residence_address || null) : null,
      social_media: cleanSocial,
      registration_ip: req.ip,
      device_hash: getDeviceHash(req.headers['user-agent']),
      data_consent: true,
      consent_date: new Date(),
      additional_data: {
        padron_synced_at: new Date(),
        accepted_terms_at: new Date(),
        terms_version: '2025-01-25',
        privacy_version: '2025-01-25'
      }
    };

    if (citizen) {
      // Update parcial - mantiene campos previos llenos
      const updateFields = {
        phone: phone || citizen.phone,
        email: email || citizen.email
      };
      // Si llego social_media nuevo, hacer merge no-destructivo
      if (Object.keys(cleanSocial).length > 0) {
        updateFields.social_media = { ...(citizen.social_media || {}), ...cleanSocial };
      }
      if (use_alt_address) {
        updateFields.province = residence_province || citizen.province;
        updateFields.administrative_zone = residence_municipality || citizen.administrative_zone;
        updateFields.neighborhood = residence_neighborhood || citizen.neighborhood;
        updateFields.full_address = residence_address || citizen.full_address;
      }
      await citizen.update(updateFields);
    } else {
      citizen = await Citizen.create({
        cedula: cedulaCheck.formatted,
        ...baseData,
        registration_source: registration_source || 'public_landing',
        biometric_status: 'NONE',
        active: true
      });
    }

    res.status(isNew ? 201 : 200).json({
      message: isNew ? 'Registro exitoso' : 'Datos actualizados',
      citizen_id: citizen.id,
      biometric_status: citizen.biometric_status,
      first_name: padronCitizen.first_name,
      last_name: padronCitizen.last_name,
      is_new: isNew
    });
  } catch (err) {
    console.error('[public-register] error:', err);
    res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Error al procesar el registro' });
  }
});

// ============================================================
// FIN ENDPOINTS PUBLICOS - de aqui en adelante requieren auth
// ============================================================

// All other routes require authentication
router.use(authenticate);

// GET /stats/summary - Must be before /:id to avoid conflict
router.get('/stats/summary', async (req, res) => {
  try {
    const total = await Citizen.count();
    const active = await Citizen.count({ where: { active: true } });
    const inactive = await Citizen.count({ where: { active: false } });

    const byProvince = await Citizen.findAll({
      attributes: [
        'province',
        [sequelize.fn('COUNT', sequelize.col('id')), 'count']
      ],
      group: ['province'],
      order: [[sequelize.literal('count'), 'DESC']],
      raw: true
    });

    const byMonth = await Citizen.findAll({
      attributes: [
        [sequelize.fn('DATE_FORMAT', sequelize.col('created_at'), '%Y-%m'), 'month'],
        [sequelize.fn('COUNT', sequelize.col('id')), 'count']
      ],
      group: [sequelize.fn('DATE_FORMAT', sequelize.col('created_at'), '%Y-%m')],
      order: [[sequelize.literal('month'), 'DESC']],
      limit: 12,
      raw: true
    });

    res.json({
      message: 'Estadisticas de ciudadanos obtenidas exitosamente',
      stats: {
        total,
        active,
        inactive,
        byProvince,
        byMonth
      }
    });
  } catch (err) {
    console.error('Error al obtener estadisticas:', err);
    res.status(500).json({ error: 'Error al obtener estadisticas de ciudadanos' });
  }
});

// GET / - List citizens with pagination, search and source filtering
router.get('/', async (req, res) => {
  try {
    const {
      page = 1,
      limit = 20,
      search,
      province,
      administrative_zone,    // municipio
      registration_source,
      source_landing_id,
      source_landing_slug,
      source_partner_id,
      active,
      completion_status,      // 'PENDING' | 'COMPLETE'
      completeness_min,       // 0-100, filtro por rango
      completeness_max
    } = req.query;

    const where = {};

    if (search) {
      where[Op.or] = [
        { full_name: { [Op.like]: `%${search}%` } },
        { last_name: { [Op.like]: `%${search}%` } },
        { cedula: { [Op.like]: `%${search}%` } },
        { email: { [Op.like]: `%${search}%` } }
      ];
    }

    if (province) where.province = province;
    if (administrative_zone) where.administrative_zone = administrative_zone;
    if (active !== undefined) where.active = active === 'true';
    if (registration_source) where.registration_source = registration_source;
    if (source_landing_id) where.source_landing_id = source_landing_id;
    if (source_landing_slug) where.source_landing_slug = source_landing_slug;
    if (source_partner_id) where.source_partner_id = source_partner_id;
    if (completion_status) where.completion_status = completion_status;
    // Row-Level Security: PARTNER users solo ven citizens de su partner_id
    const { applyRlsToWhere } = require('../middleware/rls');
    applyRlsToWhere(req, 'Citizen', where);
    if (completeness_min || completeness_max) {
      where.completeness_percent = {};
      if (completeness_min) where.completeness_percent[Op.gte] = parseInt(completeness_min, 10);
      if (completeness_max) where.completeness_percent[Op.lte] = parseInt(completeness_max, 10);
    }

    const query = paginate({
      where,
      order: [['created_at', 'DESC']]
    }, { page, limit });

    const { count, rows } = await Citizen.findAndCountAll(query);

    res.json({
      message: 'Ciudadanos obtenidos exitosamente',
      data: rows,
      pagination: buildPaginationMeta(count, page, limit)
    });
  } catch (err) {
    console.error('Error al listar ciudadanos:', err);
    res.status(500).json({ error: 'Error al obtener lista de ciudadanos' });
  }
});

// GET /:id - Get citizen by ID with related info
router.get('/:id', async (req, res) => {
  try {
    const citizen = await Citizen.findByPk(req.params.id, {
      include: [
        { model: BiometricVerification },
        { model: SocialInfluencer }
      ]
    });

    if (!citizen) {
      return res.status(404).json({ error: 'Ciudadano no encontrado' });
    }

    res.json({
      message: 'Ciudadano obtenido exitosamente',
      data: citizen
    });
  } catch (err) {
    console.error('Error al obtener ciudadano:', err);
    res.status(500).json({ error: 'Error al obtener ciudadano' });
  }
});

// POST / - Create citizen
router.post('/', async (req, res) => {
  try {
    const { cedula, full_name, last_name, email, phone, birth_date, gender,
            location, province, administrative_zone, neighborhood, full_address,
            additional_data, registration_source, data_consent } = req.body;

    if (!cedula || !full_name || !last_name) {
      return res.status(400).json({ error: 'Cedula, nombre y apellido son requeridos' });
    }

    // Validate cedula
    const cedulaResult = validateCedula(cedula);
    if (!cedulaResult.valid) {
      return res.status(400).json({ error: cedulaResult.error });
    }

    // Check for duplicates
    const existingCedula = await Citizen.findOne({ where: { cedula: cedulaResult.formatted } });
    if (existingCedula) {
      return res.status(409).json({ error: 'Ya existe un ciudadano con esa cedula' });
    }

    if (email) {
      const existingEmail = await Citizen.findOne({ where: { email } });
      if (existingEmail) {
        return res.status(409).json({ error: 'Ya existe un ciudadano con ese email' });
      }
    }

    const registration_ip = req.ip || req.connection.remoteAddress;
    const device_hash = getDeviceHash(req.headers['user-agent']);

    const citizen = await Citizen.create({
      cedula: cedulaResult.formatted,
      full_name,
      last_name,
      email: email || null,
      phone: phone || null,
      birth_date: birth_date || null,
      gender: gender || null,
      location: location || null,
      province: province || null,
      administrative_zone: administrative_zone || null,
      neighborhood: neighborhood || null,
      full_address: full_address || null,
      additional_data: additional_data || {},
      registration_source: registration_source || 'admin',
      registration_ip,
      device_hash,
      data_consent: data_consent || false,
      consent_date: data_consent ? new Date() : null
    });

    res.status(201).json({
      message: 'Ciudadano registrado exitosamente',
      data: citizen
    });
  } catch (err) {
    console.error('Error al crear ciudadano:', err);
    res.status(500).json({ error: 'Error al registrar ciudadano' });
  }
});

// PUT /:id - Update citizen
router.put('/:id', async (req, res) => {
  try {
    const citizen = await Citizen.findByPk(req.params.id);

    if (!citizen) {
      return res.status(404).json({ error: 'Ciudadano no encontrado' });
    }

    // If cedula is being changed, validate the new one
    if (req.body.cedula && req.body.cedula !== citizen.cedula) {
      const cedulaResult = validateCedula(req.body.cedula);
      if (!cedulaResult.valid) {
        return res.status(400).json({ error: cedulaResult.error });
      }
      const existingCedula = await Citizen.findOne({
        where: { cedula: cedulaResult.formatted, id: { [Op.ne]: req.params.id } }
      });
      if (existingCedula) {
        return res.status(409).json({ error: 'Ya existe un ciudadano con esa cedula' });
      }
      req.body.cedula = cedulaResult.formatted;
    }

    // If email is being changed, check duplicates
    if (req.body.email && req.body.email !== citizen.email) {
      const existingEmail = await Citizen.findOne({
        where: { email: req.body.email, id: { [Op.ne]: req.params.id } }
      });
      if (existingEmail) {
        return res.status(409).json({ error: 'Ya existe un ciudadano con ese email' });
      }
    }

    await citizen.update(req.body);

    res.json({
      message: 'Ciudadano actualizado exitosamente',
      data: citizen
    });
  } catch (err) {
    console.error('Error al actualizar ciudadano:', err);
    res.status(500).json({ error: 'Error al actualizar ciudadano' });
  }
});

// DELETE /:id - Hard delete (removes row from DB)
// Si ?soft=true, solo marca active=false en vez de borrar.
router.delete('/:id', async (req, res) => {
  try {
    const citizen = await Citizen.findByPk(req.params.id);

    if (!citizen) {
      return res.status(404).json({ error: 'Ciudadano no encontrado' });
    }

    if (req.query.soft === 'true') {
      await citizen.update({ active: false });
      return res.json({ message: 'Ciudadano desactivado exitosamente' });
    }

    // Hard delete - remueve de la tabla completamente
    await citizen.destroy();
    res.json({ message: 'Ciudadano eliminado exitosamente' });
  } catch (err) {
    console.error('Error al eliminar ciudadano:', err);
    // Si hay FK constraint (por ejemplo members, biometric, etc), devolver mensaje claro
    if (err.name === 'SequelizeForeignKeyConstraintError') {
      return res.status(409).json({
        error: 'No se puede eliminar: el ciudadano tiene registros asociados (afiliaciones, biometricos, etc). Use ?soft=true para desactivarlo.'
      });
    }
    res.status(500).json({ error: 'Error al eliminar ciudadano' });
  }
});

// POST /import - Bulk import citizens
router.post('/import', async (req, res) => {
  try {
    const { citizens } = req.body;

    if (!Array.isArray(citizens) || citizens.length === 0) {
      return res.status(400).json({ error: 'Se requiere un arreglo de ciudadanos' });
    }

    const results = { created: 0, errors: [] };
    const registration_ip = req.ip || req.connection.remoteAddress;
    const device_hash = getDeviceHash(req.headers['user-agent']);

    for (let i = 0; i < citizens.length; i++) {
      try {
        const c = citizens[i];
        const cedulaResult = validateCedula(c.cedula);
        if (!cedulaResult.valid) {
          results.errors.push({ index: i, cedula: c.cedula, error: cedulaResult.error });
          continue;
        }

        const existing = await Citizen.findOne({ where: { cedula: cedulaResult.formatted } });
        if (existing) {
          results.errors.push({ index: i, cedula: c.cedula, error: 'Cedula duplicada' });
          continue;
        }

        await Citizen.create({
          ...c,
          cedula: cedulaResult.formatted,
          registration_source: c.registration_source || 'bulk_import',
          registration_ip,
          device_hash
        });
        results.created++;
      } catch (itemErr) {
        results.errors.push({ index: i, cedula: citizens[i].cedula, error: itemErr.message });
      }
    }

    res.status(201).json({
      message: `Importacion completada: ${results.created} creados, ${results.errors.length} errores`,
      results
    });
  } catch (err) {
    console.error('Error en importacion:', err);
    res.status(500).json({ error: 'Error al importar ciudadanos' });
  }
});

// GET /export/excel - Export citizens as JSON for frontend XLSX conversion
// Soporta filtros de origen (registration_source, source_partner_id, source_landing_id/slug)
// para entrega de datos a partners.
router.get('/export/excel', async (req, res) => {
  try {
    const {
      province, active,
      registration_source,
      source_partner_id,
      source_landing_id,
      source_landing_slug,
      from_date, to_date
    } = req.query;
    const where = {};

    if (province) where.province = province;
    if (active !== undefined) where.active = active === 'true';
    if (registration_source) where.registration_source = registration_source;
    if (source_partner_id) where.source_partner_id = source_partner_id;
    if (source_landing_id) where.source_landing_id = source_landing_id;
    if (source_landing_slug) where.source_landing_slug = source_landing_slug;
    if (from_date || to_date) {
      where.created_at = {};
      if (from_date) where.created_at[Op.gte] = new Date(from_date);
      if (to_date) where.created_at[Op.lte] = new Date(to_date + 'T23:59:59');
    }

    const citizens = await Citizen.findAll({
      where,
      attributes: { exclude: ['additional_data', 'device_hash', 'registration_ip'] },
      order: [['created_at', 'DESC']],
      raw: true
    });

    res.json({
      message: `${citizens.length} ciudadanos exportados exitosamente`,
      total: citizens.length,
      filters_applied: { province, active, registration_source, source_partner_id, source_landing_id, source_landing_slug, from_date, to_date },
      data: citizens
    });
  } catch (err) {
    console.error('Error al exportar ciudadanos:', err);
    res.status(500).json({ error: 'Error al exportar ciudadanos' });
  }
});

module.exports = router;
