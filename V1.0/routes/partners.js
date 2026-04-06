const express = require('express');
const router = express.Router();
const { Op, fn, col } = require('sequelize');
const { Partner, LandingPage, Survey, Citizen, SurveyResponse } = require('../models');
const { authenticate } = require('../middleware/auth');
const { paginate, buildPaginationMeta, generateApiKey } = require('../utils/helpers');

// Middleware: autenticacion requerida
router.use(authenticate);

// ============================================================
// GET / - Listar aliados con paginacion y filtros
// ============================================================
router.get('/', async (req, res) => {
  try {
    const { page = 1, limit = 20, type, plan, active, search } = req.query;
    const where = {};

    if (type) where.type = type;
    if (plan) where.plan = plan;
    if (active !== undefined) where.active = active === 'true';
    if (search) {
      where.company_name = { [Op.like]: `%${search}%` };
    }

    const query = paginate({
      where,
      attributes: { exclude: ['api_key'] },
      order: [['company_name', 'ASC']]
    }, { page, limit });

    const { count, rows } = await Partner.findAndCountAll(query);

    res.json({
      data: rows,
      pagination: buildPaginationMeta(count, page, limit)
    });
  } catch (error) {
    console.error('Error listando aliados:', error);
    res.status(500).json({ error: 'Error al listar los aliados' });
  }
});

// ============================================================
// GET /:id - Obtener aliado por ID con datos relacionados
// ============================================================
router.get('/:id', async (req, res) => {
  try {
    const partner = await Partner.findByPk(req.params.id, {
      attributes: { exclude: ['api_key'] },
      include: [
        { model: LandingPage, attributes: ['id', 'title', 'slug', 'active', 'visits'] },
        { model: Survey, attributes: ['id', 'title', 'active', 'total_responses'] }
      ]
    });

    if (!partner) {
      return res.status(404).json({ error: 'Aliado no encontrado' });
    }

    // Contar ciudadanos registrados por este aliado
    const citizenCount = await Citizen.count({
      where: { partner_id: partner.id }
    });

    res.json({
      ...partner.toJSON(),
      citizenCount
    });
  } catch (error) {
    console.error('Error obteniendo aliado:', error);
    res.status(500).json({ error: 'Error al obtener el aliado' });
  }
});

// ============================================================
// POST / - Crear aliado
// ============================================================
router.post('/', async (req, res) => {
  try {
    const data = req.body;
    const api_key = generateApiKey();

    const partner = await Partner.create({
      ...data,
      api_key
    });

    res.status(201).json(partner);
  } catch (error) {
    console.error('Error creando aliado:', error);
    res.status(500).json({ error: 'Error al crear el aliado' });
  }
});

// ============================================================
// PUT /:id - Actualizar aliado
// ============================================================
router.put('/:id', async (req, res) => {
  try {
    const partner = await Partner.findByPk(req.params.id);
    if (!partner) {
      return res.status(404).json({ error: 'Aliado no encontrado' });
    }

    // No permitir actualizar api_key por esta ruta
    const { api_key, ...updateData } = req.body;
    await partner.update(updateData);

    res.json(partner);
  } catch (error) {
    console.error('Error actualizando aliado:', error);
    res.status(500).json({ error: 'Error al actualizar el aliado' });
  }
});

// ============================================================
// DELETE /:id - Soft delete (desactivar)
// ============================================================
router.delete('/:id', async (req, res) => {
  try {
    const partner = await Partner.findByPk(req.params.id);
    if (!partner) {
      return res.status(404).json({ error: 'Aliado no encontrado' });
    }

    await partner.update({ active: false });
    res.json({ message: 'Aliado desactivado exitosamente' });
  } catch (error) {
    console.error('Error desactivando aliado:', error);
    res.status(500).json({ error: 'Error al desactivar el aliado' });
  }
});

// ============================================================
// GET /:id/stats - Estadisticas del aliado
// ============================================================
router.get('/:id/stats', async (req, res) => {
  try {
    const partner = await Partner.findByPk(req.params.id);
    if (!partner) {
      return res.status(404).json({ error: 'Aliado no encontrado' });
    }

    // Landing pages y rendimiento
    const landingPages = await LandingPage.findAll({
      where: { partner_id: partner.id },
      attributes: ['id', 'title', 'visits', 'conversions', 'active'],
      raw: true
    });

    const totalVisits = landingPages.reduce((sum, lp) => sum + (lp.visits || 0), 0);
    const totalConversions = landingPages.reduce((sum, lp) => sum + (lp.conversions || 0), 0);

    // Encuestas y respuestas
    const surveys = await Survey.findAll({
      where: { partner_id: partner.id },
      attributes: ['id', 'title', 'total_responses', 'active'],
      raw: true
    });

    const totalSurveyResponses = surveys.reduce((sum, s) => sum + (s.total_responses || 0), 0);

    // Ciudadanos registrados via este aliado
    const citizensRegistered = await Citizen.count({
      where: { partner_id: partner.id }
    });

    res.json({
      partner: { id: partner.id, company_name: partner.company_name, plan: partner.plan },
      landingPages: {
        total: landingPages.length,
        active: landingPages.filter(lp => lp.active).length,
        totalVisits,
        totalConversions,
        conversionRate: totalVisits > 0 ? ((totalConversions / totalVisits) * 100).toFixed(1) : 0
      },
      surveys: {
        total: surveys.length,
        active: surveys.filter(s => s.active).length,
        totalResponses: totalSurveyResponses
      },
      citizensRegistered
    });
  } catch (error) {
    console.error('Error obteniendo estadisticas del aliado:', error);
    res.status(500).json({ error: 'Error al obtener las estadisticas del aliado' });
  }
});

// ============================================================
// POST /:id/regenerate-key - Regenerar API key
// ============================================================
router.post('/:id/regenerate-key', async (req, res) => {
  try {
    const partner = await Partner.findByPk(req.params.id);
    if (!partner) {
      return res.status(404).json({ error: 'Aliado no encontrado' });
    }

    const newKey = generateApiKey();
    await partner.update({ api_key: newKey });

    res.json({
      message: 'API key regenerada exitosamente',
      api_key: newKey
    });
  } catch (error) {
    console.error('Error regenerando API key:', error);
    res.status(500).json({ error: 'Error al regenerar la API key del aliado' });
  }
});

// ============================================================
// PUT /:id/plan - Actualizar plan del aliado
// ============================================================
router.put('/:id/plan', async (req, res) => {
  try {
    const { plan } = req.body;
    const partner = await Partner.findByPk(req.params.id);

    if (!partner) {
      return res.status(404).json({ error: 'Aliado no encontrado' });
    }

    const validPlans = ['BASIC', 'PRO', 'ENTERPRISE'];
    if (!validPlans.includes(plan)) {
      return res.status(400).json({
        error: `Plan no valido. Los planes disponibles son: ${validPlans.join(', ')}`
      });
    }

    // Limites segun plan
    const planLimits = {
      BASIC: { max_landing_pages: 1, max_surveys: 10, can_export_data: false },
      PRO: { max_landing_pages: 5, max_surveys: 50, can_export_data: true },
      ENTERPRISE: { max_landing_pages: 50, max_surveys: 500, can_export_data: true }
    };

    const limits = planLimits[plan];

    await partner.update({
      plan,
      max_landing_pages: limits.max_landing_pages,
      max_surveys: limits.max_surveys,
      can_export_data: limits.can_export_data
    });

    res.json({
      message: `Plan actualizado a ${plan} exitosamente`,
      partner: {
        id: partner.id,
        plan,
        max_landing_pages: limits.max_landing_pages,
        max_surveys: limits.max_surveys,
        can_export_data: limits.can_export_data
      }
    });
  } catch (error) {
    console.error('Error actualizando plan:', error);
    res.status(500).json({ error: 'Error al actualizar el plan del aliado' });
  }
});

module.exports = router;
