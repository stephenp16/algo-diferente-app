const express = require('express');
const router = express.Router();
const { Op } = require('sequelize');
const { Citizen, BiometricVerification, SocialInfluencer, sequelize } = require('../models');
const { authenticate } = require('../middleware/auth');
const { validateCedula } = require('../utils/cedula');
const { paginate, buildPaginationMeta, getDeviceHash } = require('../utils/helpers');

// All routes require authentication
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
      registration_source,    // categoria: admin_create, public_landing, partner_landing, mobile_app, etc
      source_landing_id,      // landing especifica
      source_landing_slug,    // alternativa por slug
      source_partner_id,      // todos los registros de un partner (across landings)
      active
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
    if (active !== undefined) where.active = active === 'true';
    if (registration_source) where.registration_source = registration_source;
    if (source_landing_id) where.source_landing_id = source_landing_id;
    if (source_landing_slug) where.source_landing_slug = source_landing_slug;
    if (source_partner_id) where.source_partner_id = source_partner_id;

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

// DELETE /:id - Soft delete
router.delete('/:id', async (req, res) => {
  try {
    const citizen = await Citizen.findByPk(req.params.id);

    if (!citizen) {
      return res.status(404).json({ error: 'Ciudadano no encontrado' });
    }

    await citizen.update({ active: false });

    res.json({ message: 'Ciudadano desactivado exitosamente' });
  } catch (err) {
    console.error('Error al desactivar ciudadano:', err);
    res.status(500).json({ error: 'Error al desactivar ciudadano' });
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
router.get('/export/excel', async (req, res) => {
  try {
    const { province, active } = req.query;
    const where = {};

    if (province) where.province = province;
    if (active !== undefined) where.active = active === 'true';

    const citizens = await Citizen.findAll({
      where,
      attributes: { exclude: ['additional_data', 'device_hash', 'registration_ip'] },
      order: [['created_at', 'DESC']],
      raw: true
    });

    res.json({
      message: `${citizens.length} ciudadanos exportados exitosamente`,
      data: citizens
    });
  } catch (err) {
    console.error('Error al exportar ciudadanos:', err);
    res.status(500).json({ error: 'Error al exportar ciudadanos' });
  }
});

module.exports = router;
