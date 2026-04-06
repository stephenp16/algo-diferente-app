const express = require('express');
const router = express.Router();
const { Op } = require('sequelize');
const { Survey, SurveyResponse, Citizen, sequelize } = require('../models');
const { authenticate, optionalAuth } = require('../middleware/auth');
const { paginate, buildPaginationMeta, getDeviceHash } = require('../utils/helpers');
const claudeService = require('../services/claude');

// GET / - List surveys with pagination and filters
router.get('/', authenticate, async (req, res) => {
  try {
    const { page = 1, limit = 20, status, type, partner_id } = req.query;

    const where = {};
    if (status) where.status = status;
    if (type) where.type = type;
    if (partner_id) where.partner_id = partner_id;

    const query = paginate({
      where,
      include: [{ association: 'creator', attributes: ['id', 'full_name', 'email'] }],
      order: [['created_at', 'DESC']]
    }, { page, limit });

    const { count, rows } = await Survey.findAndCountAll(query);

    res.json({
      message: 'Encuestas obtenidas exitosamente',
      data: rows,
      pagination: buildPaginationMeta(count, page, limit)
    });
  } catch (err) {
    console.error('Error al listar encuestas:', err);
    res.status(500).json({ error: 'Error al obtener encuestas' });
  }
});

// GET /:id - Get survey by ID with response count
router.get('/:id', authenticate, async (req, res) => {
  try {
    const survey = await Survey.findByPk(req.params.id, {
      include: [{ association: 'creator', attributes: ['id', 'full_name', 'email'] }]
    });

    if (!survey) {
      return res.status(404).json({ error: 'Encuesta no encontrada' });
    }

    const responseCount = await SurveyResponse.count({ where: { survey_id: survey.id } });

    res.json({
      message: 'Encuesta obtenida exitosamente',
      data: { ...survey.toJSON(), responseCount }
    });
  } catch (err) {
    console.error('Error al obtener encuesta:', err);
    res.status(500).json({ error: 'Error al obtener encuesta' });
  }
});

// POST / - Create survey
router.post('/', authenticate, async (req, res) => {
  try {
    const { title, description, start_date, end_date, type, questions,
            segmentation, partner_id, public_visible, requires_login,
            allows_anonymous, max_responses_per_user } = req.body;

    if (!title || !start_date || !end_date) {
      return res.status(400).json({ error: 'Titulo, fecha de inicio y fecha de fin son requeridos' });
    }

    const survey = await Survey.create({
      title,
      description: description || null,
      creator_id: req.user.id,
      start_date,
      end_date,
      status: 'DRAFT',
      type: type || null,
      questions: questions || { questions: [] },
      segmentation: segmentation || {},
      partner_id: partner_id || null,
      public_visible: public_visible || false,
      requires_login: requires_login !== undefined ? requires_login : true,
      allows_anonymous: allows_anonymous || false,
      max_responses_per_user: max_responses_per_user || 1
    });

    res.status(201).json({
      message: 'Encuesta creada exitosamente',
      data: survey
    });
  } catch (err) {
    console.error('Error al crear encuesta:', err);
    res.status(500).json({ error: 'Error al crear encuesta' });
  }
});

// PUT /:id - Update survey (only if DRAFT or by ADMIN)
router.put('/:id', authenticate, async (req, res) => {
  try {
    const survey = await Survey.findByPk(req.params.id);

    if (!survey) {
      return res.status(404).json({ error: 'Encuesta no encontrada' });
    }

    if (survey.status !== 'DRAFT' && !['SUPERADMIN', 'ADMIN'].includes(req.user.role)) {
      return res.status(403).json({
        error: 'Solo se pueden editar encuestas en borrador. Administradores pueden editar en cualquier estado'
      });
    }

    await survey.update(req.body);

    res.json({
      message: 'Encuesta actualizada exitosamente',
      data: survey
    });
  } catch (err) {
    console.error('Error al actualizar encuesta:', err);
    res.status(500).json({ error: 'Error al actualizar encuesta' });
  }
});

// DELETE /:id - Delete survey
router.delete('/:id', authenticate, async (req, res) => {
  try {
    const survey = await Survey.findByPk(req.params.id);

    if (!survey) {
      return res.status(404).json({ error: 'Encuesta no encontrada' });
    }

    await survey.destroy();

    res.json({ message: 'Encuesta eliminada exitosamente' });
  } catch (err) {
    console.error('Error al eliminar encuesta:', err);
    res.status(500).json({ error: 'Error al eliminar encuesta' });
  }
});

// POST /:id/publish - Change status to ACTIVE
router.post('/:id/publish', authenticate, async (req, res) => {
  try {
    const survey = await Survey.findByPk(req.params.id);

    if (!survey) {
      return res.status(404).json({ error: 'Encuesta no encontrada' });
    }

    if (survey.status === 'ACTIVE') {
      return res.status(400).json({ error: 'La encuesta ya esta activa' });
    }

    if (survey.status === 'CLOSED') {
      return res.status(400).json({ error: 'No se puede publicar una encuesta cerrada' });
    }

    await survey.update({ status: 'ACTIVE' });

    res.json({
      message: 'Encuesta publicada exitosamente',
      data: survey
    });
  } catch (err) {
    console.error('Error al publicar encuesta:', err);
    res.status(500).json({ error: 'Error al publicar encuesta' });
  }
});

// POST /:id/close - Change status to CLOSED
router.post('/:id/close', authenticate, async (req, res) => {
  try {
    const survey = await Survey.findByPk(req.params.id);

    if (!survey) {
      return res.status(404).json({ error: 'Encuesta no encontrada' });
    }

    if (survey.status === 'CLOSED') {
      return res.status(400).json({ error: 'La encuesta ya esta cerrada' });
    }

    await survey.update({ status: 'CLOSED' });

    res.json({
      message: 'Encuesta cerrada exitosamente',
      data: survey
    });
  } catch (err) {
    console.error('Error al cerrar encuesta:', err);
    res.status(500).json({ error: 'Error al cerrar encuesta' });
  }
});

// POST /:id/respond - Submit survey response (optionalAuth)
router.post('/:id/respond', optionalAuth, async (req, res) => {
  try {
    const survey = await Survey.findByPk(req.params.id);

    if (!survey) {
      return res.status(404).json({ error: 'Encuesta no encontrada' });
    }

    if (survey.status !== 'ACTIVE') {
      return res.status(400).json({ error: 'La encuesta no esta activa para recibir respuestas' });
    }

    const { responses, citizen_id, response_time_seconds } = req.body;

    if (!responses) {
      return res.status(400).json({ error: 'Las respuestas son requeridas' });
    }

    const respondentId = citizen_id || (req.user ? req.user.id : null);

    // Check max responses per user
    if (respondentId && survey.max_responses_per_user) {
      const existingCount = await SurveyResponse.count({
        where: { survey_id: survey.id, citizen_id: respondentId }
      });
      if (existingCount >= survey.max_responses_per_user) {
        return res.status(400).json({
          error: `Ha alcanzado el maximo de ${survey.max_responses_per_user} respuesta(s) para esta encuesta`
        });
      }
    }

    // Check segmentation
    if (survey.segmentation && Object.keys(survey.segmentation).length > 0 && respondentId) {
      const citizen = await Citizen.findByPk(respondentId);
      if (citizen) {
        const seg = survey.segmentation;
        if (seg.province && citizen.province !== seg.province) {
          return res.status(403).json({ error: 'No cumple con los criterios de segmentacion de esta encuesta' });
        }
        if (seg.gender && citizen.gender !== seg.gender) {
          return res.status(403).json({ error: 'No cumple con los criterios de segmentacion de esta encuesta' });
        }
      }
    }

    const response_ip = req.ip || req.connection.remoteAddress;
    const device_hash = getDeviceHash(req.headers['user-agent']);

    const surveyResponse = await SurveyResponse.create({
      survey_id: survey.id,
      citizen_id: respondentId,
      responses,
      response_ip,
      device_hash,
      response_time_seconds: response_time_seconds || null
    });

    res.status(201).json({
      message: 'Respuesta registrada exitosamente',
      data: surveyResponse
    });
  } catch (err) {
    console.error('Error al registrar respuesta:', err);
    if (err.name === 'SequelizeUniqueConstraintError') {
      return res.status(409).json({ error: 'Ya ha respondido esta encuesta' });
    }
    res.status(500).json({ error: 'Error al registrar respuesta' });
  }
});

// GET /:id/responses - List responses with pagination
router.get('/:id/responses', authenticate, async (req, res) => {
  try {
    const { page = 1, limit = 20 } = req.query;

    const survey = await Survey.findByPk(req.params.id);
    if (!survey) {
      return res.status(404).json({ error: 'Encuesta no encontrada' });
    }

    const query = paginate({
      where: { survey_id: req.params.id },
      include: [{ model: Citizen, attributes: ['id', 'full_name', 'cedula', 'province'] }],
      order: [['created_at', 'DESC']]
    }, { page, limit });

    const { count, rows } = await SurveyResponse.findAndCountAll(query);

    res.json({
      message: 'Respuestas obtenidas exitosamente',
      data: rows,
      pagination: buildPaginationMeta(count, page, limit)
    });
  } catch (err) {
    console.error('Error al listar respuestas:', err);
    res.status(500).json({ error: 'Error al obtener respuestas' });
  }
});

// GET /:id/analytics - Get response analytics
router.get('/:id/analytics', authenticate, async (req, res) => {
  try {
    const survey = await Survey.findByPk(req.params.id);
    if (!survey) {
      return res.status(404).json({ error: 'Encuesta no encontrada' });
    }

    const totalResponses = await SurveyResponse.count({ where: { survey_id: req.params.id } });
    const completedResponses = await SurveyResponse.count({
      where: { survey_id: req.params.id, completed: true }
    });

    const avgResponseTime = await SurveyResponse.findOne({
      where: { survey_id: req.params.id, response_time_seconds: { [Op.ne]: null } },
      attributes: [[sequelize.fn('AVG', sequelize.col('response_time_seconds')), 'avg_time']],
      raw: true
    });

    // Aggregate responses by question
    const allResponses = await SurveyResponse.findAll({
      where: { survey_id: req.params.id },
      attributes: ['responses'],
      raw: true
    });

    const questionAnalytics = {};
    allResponses.forEach(r => {
      const resp = typeof r.responses === 'string' ? JSON.parse(r.responses) : r.responses;
      if (resp && typeof resp === 'object') {
        Object.entries(resp).forEach(([questionKey, answer]) => {
          if (!questionAnalytics[questionKey]) {
            questionAnalytics[questionKey] = {};
          }
          const answerStr = String(answer);
          questionAnalytics[questionKey][answerStr] = (questionAnalytics[questionKey][answerStr] || 0) + 1;
        });
      }
    });

    res.json({
      message: 'Analiticas obtenidas exitosamente',
      data: {
        totalResponses,
        completedResponses,
        averageResponseTimeSeconds: avgResponseTime ? Math.round(avgResponseTime.avg_time) : null,
        questionAnalytics
      }
    });
  } catch (err) {
    console.error('Error al obtener analiticas:', err);
    res.status(500).json({ error: 'Error al obtener analiticas de la encuesta' });
  }
});

// POST /:id/analyze-ai - AI analysis of survey responses
router.post('/:id/analyze-ai', authenticate, async (req, res) => {
  try {
    const survey = await Survey.findByPk(req.params.id);
    if (!survey) {
      return res.status(404).json({ error: 'Encuesta no encontrada' });
    }

    const responses = await SurveyResponse.findAll({
      where: { survey_id: req.params.id },
      include: [{ model: Citizen, attributes: ['province', 'gender', 'administrative_zone'] }],
      raw: true,
      nest: true
    });

    if (responses.length === 0) {
      return res.status(400).json({ error: 'No hay respuestas para analizar' });
    }

    const analysis = await claudeService.analyzeSurveyResponses(survey.title, responses);

    res.json({
      message: 'Analisis de IA completado exitosamente',
      data: {
        surveyTitle: survey.title,
        totalResponsesAnalyzed: responses.length,
        analysis
      }
    });
  } catch (err) {
    console.error('Error en analisis de IA:', err);
    res.status(500).json({ error: 'Error al realizar analisis de IA' });
  }
});

module.exports = router;
