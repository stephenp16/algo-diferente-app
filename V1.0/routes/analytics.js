const express = require('express');
const router = express.Router();
const { Op, fn, col, literal } = require('sequelize');
const {
  Citizen, Report, Survey, SurveyResponse, Partner,
  AnalyticsSegment, AnalyticsReport, MlPrediction, sequelize
} = require('../models');
const { authenticate } = require('../middleware/auth');
const { paginate, buildPaginationMeta } = require('../utils/helpers');
const claudeService = require('../services/claude');

// Todas las rutas requieren autenticacion
router.use(authenticate);

// GET /dashboard - Estadisticas principales del dashboard
router.get('/dashboard', async (req, res) => {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const [
      totalCitizens,
      totalReports,
      totalSurveys,
      totalPartners,
      todayRegistrations,
      reportsByStatus,
      topProvinces
    ] = await Promise.all([
      Citizen.count(),
      Report.count(),
      Survey.count(),
      Partner.count(),
      Citizen.count({ where: { createdAt: { [Op.gte]: today } } }),
      Report.findAll({
        attributes: ['status', [fn('COUNT', col('id')), 'count']],
        group: ['status'],
        raw: true
      }),
      Citizen.findAll({
        attributes: ['province', [fn('COUNT', col('id')), 'count']],
        where: { province: { [Op.ne]: null } },
        group: ['province'],
        order: [[literal('count'), 'DESC']],
        limit: 10,
        raw: true
      })
    ]);

    res.json({
      data: {
        total_citizens: totalCitizens,
        total_reports: totalReports,
        total_surveys: totalSurveys,
        total_partners: totalPartners,
        today_registrations: todayRegistrations,
        reports_by_status: reportsByStatus,
        top_provinces: topProvinces
      }
    });
  } catch (err) {
    console.error('Error al obtener dashboard:', err);
    res.status(500).json({ error: 'Error al obtener estadisticas del dashboard' });
  }
});

// GET /segments - Listar segmentos con paginacion
router.get('/segments', async (req, res) => {
  try {
    const { page = 1, limit = 20, partner_id } = req.query;
    const where = {};

    if (partner_id) where.partner_id = partner_id;

    const { count, rows } = await AnalyticsSegment.findAndCountAll({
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
    console.error('Error al listar segmentos:', err);
    res.status(500).json({ error: 'Error al obtener los segmentos' });
  }
});

// POST /segments - Crear segmento
router.post('/segments', async (req, res) => {
  try {
    const { segment_name, description, partner_id, criteria } = req.body;

    if (!segment_name || !partner_id || !criteria) {
      return res.status(400).json({ error: 'Nombre del segmento, partner_id y criterios son requeridos' });
    }

    // Calcular citizen_count basado en criterios
    const citizenWhere = {};
    if (criteria.province) citizenWhere.province = criteria.province;
    if (criteria.gender) citizenWhere.gender = criteria.gender;
    if (criteria.active !== undefined) citizenWhere.active = criteria.active;
    if (criteria.min_age || criteria.max_age) {
      const now = new Date();
      if (criteria.min_age) {
        const maxBirthDate = new Date(now.getFullYear() - criteria.min_age, now.getMonth(), now.getDate());
        citizenWhere.birth_date = { ...citizenWhere.birth_date, [Op.lte]: maxBirthDate };
      }
      if (criteria.max_age) {
        const minBirthDate = new Date(now.getFullYear() - criteria.max_age, now.getMonth(), now.getDate());
        citizenWhere.birth_date = { ...citizenWhere.birth_date, [Op.gte]: minBirthDate };
      }
    }
    if (criteria.registration_source) citizenWhere.registration_source = criteria.registration_source;

    const citizenCount = await Citizen.count({ where: citizenWhere });

    const segment = await AnalyticsSegment.create({
      segment_name,
      description,
      partner_id,
      criteria,
      citizen_count: citizenCount,
      last_update: new Date()
    });

    res.status(201).json({
      message: 'Segmento creado exitosamente',
      data: segment
    });
  } catch (err) {
    console.error('Error al crear segmento:', err);
    res.status(500).json({ error: 'Error al crear el segmento' });
  }
});

// PUT /segments/:id - Actualizar segmento
router.put('/segments/:id', async (req, res) => {
  try {
    const segment = await AnalyticsSegment.findByPk(req.params.id);
    if (!segment) {
      return res.status(404).json({ error: 'Segmento no encontrado' });
    }

    const { segment_name, description, criteria } = req.body;
    const updateData = { segment_name, description, criteria };

    // Recalcular citizen_count si cambian los criterios
    if (criteria) {
      const citizenWhere = {};
      if (criteria.province) citizenWhere.province = criteria.province;
      if (criteria.gender) citizenWhere.gender = criteria.gender;
      if (criteria.active !== undefined) citizenWhere.active = criteria.active;
      if (criteria.registration_source) citizenWhere.registration_source = criteria.registration_source;

      updateData.citizen_count = await Citizen.count({ where: citizenWhere });
      updateData.last_update = new Date();
    }

    await segment.update(updateData);

    res.json({
      message: 'Segmento actualizado exitosamente',
      data: segment
    });
  } catch (err) {
    console.error('Error al actualizar segmento:', err);
    res.status(500).json({ error: 'Error al actualizar el segmento' });
  }
});

// DELETE /segments/:id - Eliminar segmento
router.delete('/segments/:id', async (req, res) => {
  try {
    const segment = await AnalyticsSegment.findByPk(req.params.id);
    if (!segment) {
      return res.status(404).json({ error: 'Segmento no encontrado' });
    }

    await segment.destroy();

    res.json({ message: 'Segmento eliminado exitosamente' });
  } catch (err) {
    console.error('Error al eliminar segmento:', err);
    res.status(500).json({ error: 'Error al eliminar el segmento' });
  }
});

// GET /reports - Listar reportes analiticos con paginacion
router.get('/reports', async (req, res) => {
  try {
    const { page = 1, limit = 20, partner_id, report_type } = req.query;
    const where = {};

    if (partner_id) where.partner_id = partner_id;
    if (report_type) where.report_type = report_type;

    const { count, rows } = await AnalyticsReport.findAndCountAll({
      where,
      ...paginate({}, { page, limit }),
      include: [{ model: Partner, attributes: ['id', 'company_name'] }],
      order: [['generation_date', 'DESC']]
    });

    res.json({
      data: rows,
      pagination: buildPaginationMeta(count, page, limit)
    });
  } catch (err) {
    console.error('Error al listar reportes:', err);
    res.status(500).json({ error: 'Error al obtener los reportes analiticos' });
  }
});

// POST /reports/generate - Generar reporte analitico para un partner
router.post('/reports/generate', async (req, res) => {
  try {
    const { partner_id, report_type, title, description, period_start_date, period_end_date } = req.body;

    if (!partner_id || !report_type || !title || !period_start_date || !period_end_date) {
      return res.status(400).json({
        error: 'Partner, tipo de reporte, titulo y rango de fechas son requeridos'
      });
    }

    const partner = await Partner.findByPk(partner_id);
    if (!partner) {
      return res.status(404).json({ error: 'Partner no encontrado' });
    }

    const startDate = new Date(period_start_date);
    const endDate = new Date(period_end_date);

    // Calcular estadisticas para el rango de fechas
    const dateFilter = { createdAt: { [Op.between]: [startDate, endDate] } };

    const [
      totalCitizens,
      newCitizens,
      totalReports,
      totalSurveyResponses,
      citizensByProvince
    ] = await Promise.all([
      Citizen.count({ where: { registration_source: partner.company_name } }),
      Citizen.count({
        where: { registration_source: partner.company_name, ...dateFilter }
      }),
      Report.count({ where: dateFilter }),
      SurveyResponse.count({ where: dateFilter }),
      Citizen.findAll({
        attributes: ['province', [fn('COUNT', col('id')), 'count']],
        where: { registration_source: partner.company_name, province: { [Op.ne]: null } },
        group: ['province'],
        order: [[literal('count'), 'DESC']],
        raw: true
      })
    ]);

    const content = {
      total_citizens: totalCitizens,
      new_citizens_in_period: newCitizens,
      total_reports: totalReports,
      total_survey_responses: totalSurveyResponses,
      citizens_by_province: citizensByProvince,
      generated_by: req.user.id,
      generated_at: new Date().toISOString()
    };

    const report = await AnalyticsReport.create({
      partner_id,
      report_type,
      title,
      description,
      content,
      period_start_date: startDate,
      period_end_date: endDate,
      generation_date: new Date()
    });

    res.status(201).json({
      message: 'Reporte generado exitosamente',
      data: report
    });
  } catch (err) {
    console.error('Error al generar reporte:', err);
    res.status(500).json({ error: 'Error al generar el reporte analitico' });
  }
});

// GET /predictions - Listar predicciones ML
router.get('/predictions', async (req, res) => {
  try {
    const { page = 1, limit = 20, model_type } = req.query;
    const where = {};

    if (model_type) where.model_type = model_type;

    const { count, rows } = await MlPrediction.findAndCountAll({
      where,
      ...paginate({}, { page, limit }),
      order: [['prediction_date', 'DESC']]
    });

    res.json({
      data: rows,
      pagination: buildPaginationMeta(count, page, limit)
    });
  } catch (err) {
    console.error('Error al listar predicciones:', err);
    res.status(500).json({ error: 'Error al obtener las predicciones' });
  }
});

// GET /trends - Tendencias de registros, reportes y encuestas (ultimos 30 dias)
router.get('/trends', async (req, res) => {
  try {
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const dateFilter = { createdAt: { [Op.gte]: thirtyDaysAgo } };

    const [citizenTrend, reportTrend, surveyTrend] = await Promise.all([
      Citizen.findAll({
        attributes: [
          [fn('DATE', col('created_at')), 'date'],
          [fn('COUNT', col('id')), 'count']
        ],
        where: dateFilter,
        group: [fn('DATE', col('created_at'))],
        order: [[fn('DATE', col('created_at')), 'ASC']],
        raw: true
      }),
      Report.findAll({
        attributes: [
          [fn('DATE', col('created_at')), 'date'],
          [fn('COUNT', col('id')), 'count']
        ],
        where: dateFilter,
        group: [fn('DATE', col('created_at'))],
        order: [[fn('DATE', col('created_at')), 'ASC']],
        raw: true
      }),
      SurveyResponse.findAll({
        attributes: [
          [fn('DATE', col('created_at')), 'date'],
          [fn('COUNT', col('id')), 'count']
        ],
        where: dateFilter,
        group: [fn('DATE', col('created_at'))],
        order: [[fn('DATE', col('created_at')), 'ASC']],
        raw: true
      })
    ]);

    res.json({
      data: {
        citizen_trend: citizenTrend,
        report_trend: reportTrend,
        survey_trend: surveyTrend
      }
    });
  } catch (err) {
    console.error('Error al obtener tendencias:', err);
    res.status(500).json({ error: 'Error al obtener las tendencias' });
  }
});

// GET /provinces - Estadisticas por provincia
router.get('/provinces', async (req, res) => {
  try {
    const [citizensByProvince, reportsByProvince] = await Promise.all([
      Citizen.findAll({
        attributes: ['province', [fn('COUNT', col('id')), 'citizens_count']],
        where: { province: { [Op.ne]: null } },
        group: ['province'],
        order: [[literal('citizens_count'), 'DESC']],
        raw: true
      }),
      Report.findAll({
        attributes: [
          'province',
          [fn('COUNT', col('id')), 'reports_count'],
          [fn('SUM', literal("CASE WHEN status = 'RESOLVED' THEN 1 ELSE 0 END")), 'resolved_count']
        ],
        where: { province: { [Op.ne]: null } },
        group: ['province'],
        raw: true
      })
    ]);

    // Combinar datos por provincia
    const provinceMap = {};
    citizensByProvince.forEach(row => {
      provinceMap[row.province] = {
        province: row.province,
        citizens_count: parseInt(row.citizens_count),
        reports_count: 0,
        resolution_rate: 0
      };
    });

    reportsByProvince.forEach(row => {
      if (!provinceMap[row.province]) {
        provinceMap[row.province] = {
          province: row.province,
          citizens_count: 0,
          reports_count: 0,
          resolution_rate: 0
        };
      }
      const reportsCount = parseInt(row.reports_count);
      const resolvedCount = parseInt(row.resolved_count) || 0;
      provinceMap[row.province].reports_count = reportsCount;
      provinceMap[row.province].resolution_rate = reportsCount > 0
        ? parseFloat(((resolvedCount / reportsCount) * 100).toFixed(2))
        : 0;
    });

    const provinces = Object.values(provinceMap).sort((a, b) => b.citizens_count - a.citizens_count);

    res.json({ data: provinces });
  } catch (err) {
    console.error('Error al obtener estadisticas por provincia:', err);
    res.status(500).json({ error: 'Error al obtener estadisticas por provincia' });
  }
});

// POST /ai-insights - Generar insights con Claude
router.post('/ai-insights', async (req, res) => {
  try {
    // Recopilar datos actuales para analisis
    const [totalCitizens, totalReports, totalPartners, recentCitizens, reportsByStatus, topProvinces] = await Promise.all([
      Citizen.count(),
      Report.count(),
      Partner.count(),
      Citizen.count({
        where: { createdAt: { [Op.gte]: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) } }
      }),
      Report.findAll({
        attributes: ['status', [fn('COUNT', col('id')), 'count']],
        group: ['status'],
        raw: true
      }),
      Citizen.findAll({
        attributes: ['province', [fn('COUNT', col('id')), 'count']],
        where: { province: { [Op.ne]: null } },
        group: ['province'],
        order: [[literal('count'), 'DESC']],
        limit: 5,
        raw: true
      })
    ]);

    const dataContext = `
      Datos actuales de la plataforma:
      - Total ciudadanos registrados: ${totalCitizens}
      - Nuevos ciudadanos (ultimos 30 dias): ${recentCitizens}
      - Total reportes: ${totalReports}
      - Total partners: ${totalPartners}
      - Reportes por estado: ${JSON.stringify(reportsByStatus)}
      - Top provincias: ${JSON.stringify(topProvinces)}
    `;

    const insights = await claudeService.chat(
      [{ role: 'user', content: `Analiza los siguientes datos y genera insights accionables en espanol:\n${dataContext}` }],
      'Eres un analista de datos experto. Genera insights claros y accionables basados en los datos proporcionados. Responde en espanol.'
    );

    res.json({
      data: {
        insights,
        generated_at: new Date().toISOString(),
        data_summary: {
          total_citizens: totalCitizens,
          recent_citizens: recentCitizens,
          total_reports: totalReports,
          total_partners: totalPartners
        }
      }
    });
  } catch (err) {
    console.error('Error al generar insights con IA:', err);
    res.status(500).json({ error: 'Error al generar insights con inteligencia artificial' });
  }
});

module.exports = router;
