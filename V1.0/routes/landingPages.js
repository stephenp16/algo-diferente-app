const express = require('express');
const router = express.Router();
const { LandingPage, Partner, Citizen, sequelize } = require('../models');
const { authenticate } = require('../middleware/auth');
const { validateCedula } = require('../utils/cedula');
const { slugify, paginate, buildPaginationMeta } = require('../utils/helpers');
const { Op } = require('sequelize');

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
      landing_type, custom_html, external_url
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
      external_url: landing_type === 'external_url' ? external_url : null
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
      landing_type, custom_html, external_url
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

// POST /:slug/register - Registrar ciudadano via landing page (PUBLICO)
router.post('/:slug/register', async (req, res) => {
  try {
    const { slug } = req.params;
    const { cedula, full_name, last_name, email, phone, province, birth_date, gender, additional_data } = req.body;

    const landingPage = await LandingPage.findOne({
      where: { slug, active: true },
      include: [{ model: Partner, attributes: ['id', 'company_name'] }]
    });

    if (!landingPage) {
      return res.status(404).json({ error: 'Landing page no encontrada o inactiva' });
    }

    // Validar cedula
    if (!cedula || !full_name || !last_name) {
      return res.status(400).json({ error: 'Cedula, nombre y apellido son requeridos' });
    }

    const cedulaValidation = validateCedula(cedula);
    if (!cedulaValidation.valid) {
      return res.status(400).json({ error: cedulaValidation.error });
    }

    if (landingPage.requires_email && !email) {
      return res.status(400).json({ error: 'El email es requerido para esta landing page' });
    }

    if (landingPage.phone_required && !phone) {
      return res.status(400).json({ error: 'El telefono es requerido para esta landing page' });
    }

    // Verificar si el ciudadano ya existe
    let citizen = await Citizen.findOne({ where: { cedula: cedula.replace(/[-\s]/g, '') } });

    if (citizen) {
      // Actualizar datos si ya existe (mantener el origen del PRIMER registro)
      await citizen.update({
        email: email || citizen.email,
        phone: phone || citizen.phone,
        province: province || citizen.province,
        additional_data: { ...citizen.additional_data, ...additional_data }
      });
    } else {
      // Origen rastreable: tracking explicito de landing + partner para exportacion
      citizen = await Citizen.create({
        cedula: cedula.replace(/[-\s]/g, ''),
        full_name,
        last_name,
        email,
        phone,
        province,
        birth_date,
        gender,
        additional_data,
        registration_source: 'partner_landing',
        source_landing_id: landingPage.id,
        source_landing_slug: landingPage.slug,
        source_partner_id: landingPage.partner_id,
        registration_ip: req.ip,
        data_consent: true,
        consent_date: new Date()
      });
    }

    // Incrementar total_registrations y recalcular conversion_rate
    await landingPage.increment('total_registrations');
    await landingPage.reload();

    const conversionRate = landingPage.total_visits > 0
      ? ((landingPage.total_registrations / landingPage.total_visits) * 100).toFixed(2)
      : 0;

    await landingPage.update({ conversion_rate: conversionRate });

    res.status(201).json({
      message: 'Registro exitoso',
      data: { citizen_id: citizen.id }
    });
  } catch (err) {
    console.error('Error al registrar ciudadano:', err);
    if (err.name === 'SequelizeUniqueConstraintError') {
      return res.status(409).json({ error: 'Esta cedula o email ya se encuentra registrado' });
    }
    res.status(500).json({ error: 'Error al procesar el registro' });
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
