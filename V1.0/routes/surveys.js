const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const { Op } = require('sequelize');
const { Survey, SurveyResponse, Citizen, sequelize } = require('../models');
const { authenticate, optionalAuth } = require('../middleware/auth');
const { paginate, buildPaginationMeta, getDeviceHash, slugify } = require('../utils/helpers');
const claudeService = require('../services/claude');

// Optional rate limiter (loaded if installed; else noop middleware)
let publicRespondLimiter = (req, res, next) => next();
let publicReadLimiter = (req, res, next) => next();
try {
  const rateLimit = require('express-rate-limit');
  publicRespondLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 10,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'RATE_LIMIT', message: 'Demasiadas respuestas, espera un minuto' }
  });
  publicReadLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 60,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'RATE_LIMIT', message: 'Demasiadas lecturas, espera un minuto' }
  });
} catch (_) { /* opcional, sigue sin rate limit en dev */ }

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

// ============================================================
// PHASE 2: ENDPOINTS PUBLICOS DE ENCUESTAS COMPARTIBLES
// ============================================================

/**
 * Genera un slug unico para una survey. Si el slug base ya existe,
 * agrega -2, -3, etc. hasta encontrar uno libre.
 */
async function generateUniqueSlug(baseTitle) {
  let base = slugify(baseTitle).slice(0, 80) || 'encuesta';
  let candidate = base;
  let counter = 2;
  while (await Survey.findOne({ where: { slug: candidate } })) {
    candidate = `${base}-${counter}`;
    counter++;
    if (counter > 1000) {
      // Fallback random para evitar loop infinito
      candidate = `${base}-${crypto.randomBytes(4).toString('hex')}`;
      break;
    }
  }
  return candidate;
}

/**
 * POST /:id/generate-link
 * Protegido. Genera o rota slug + share_token, activa public_enabled,
 * devuelve la URL publica completa.
 */
router.post('/:id/generate-link', authenticate, async (req, res) => {
  try {
    const survey = await Survey.findByPk(req.params.id);
    if (!survey) return res.status(404).json({ error: 'Encuesta no encontrada' });

    // Si ya tiene slug y rotate=false, lo reusamos
    const rotate = req.body && req.body.rotate === true;
    let slug = survey.slug;
    if (!slug || rotate) {
      slug = await generateUniqueSlug(survey.title);
    }
    const share_token = (rotate || !survey.share_token)
      ? crypto.randomBytes(24).toString('hex')
      : survey.share_token;

    await survey.update({
      slug,
      share_token,
      public_enabled: true
    });

    // Construir URL publica usando el host de la request
    const protocol = req.protocol || 'https';
    const host = req.get('host') || 'localhost:3000';
    const public_url = `${protocol}://${host}/#/s/${slug}`;

    res.json({
      slug,
      share_token,
      public_enabled: true,
      public_url
    });
  } catch (err) {
    console.error('Error al generar enlace publico:', err);
    res.status(500).json({ error: 'Error al generar el enlace publico' });
  }
});

/**
 * PATCH /:id/public-toggle
 * Protegido. Activa o desactiva el acceso publico SIN rotar el slug
 * (util para "pausar" la encuesta sin invalidar enlaces ya distribuidos).
 */
router.patch('/:id/public-toggle', authenticate, async (req, res) => {
  try {
    const survey = await Survey.findByPk(req.params.id);
    if (!survey) return res.status(404).json({ error: 'Encuesta no encontrada' });
    if (!survey.slug) return res.status(400).json({ error: 'Genera el enlace publico primero' });

    const enabled = req.body && req.body.public_enabled === true;
    await survey.update({ public_enabled: enabled });

    res.json({ public_enabled: enabled });
  } catch (err) {
    console.error('Error toggle publico:', err);
    res.status(500).json({ error: 'Error al cambiar estado publico' });
  }
});

/**
 * GET /public/:slug
 * SIN auth, rate-limit 60/min por IP. Devuelve solo los datos minimos
 * necesarios para renderizar el formulario publico.
 */
router.get('/public/:slug', publicReadLimiter, async (req, res) => {
  try {
    const survey = await Survey.findOne({
      where: {
        slug: req.params.slug,
        public_enabled: true
      },
      attributes: ['id', 'slug', 'title', 'description', 'questions', 'allows_anonymous', 'start_date', 'end_date', 'status']
    });

    if (!survey) {
      return res.status(404).json({ error: 'Encuesta no encontrada o no esta publica' });
    }

    // Verificar ventana de fechas
    const now = new Date();
    if (survey.start_date && new Date(survey.start_date) > now) {
      return res.status(403).json({ error: 'La encuesta aun no ha iniciado', start_date: survey.start_date });
    }
    if (survey.end_date && new Date(survey.end_date) < now) {
      return res.status(403).json({ error: 'La encuesta ya ha cerrado', end_date: survey.end_date });
    }
    if (survey.status === 'CLOSED') {
      return res.status(403).json({ error: 'La encuesta esta cerrada' });
    }

    res.json({
      id: survey.id,
      slug: survey.slug,
      title: survey.title,
      description: survey.description,
      questions: survey.questions,
      allows_anonymous: survey.allows_anonymous,
      start_date: survey.start_date,
      end_date: survey.end_date
    });
  } catch (err) {
    console.error('Error al obtener encuesta publica:', err);
    res.status(500).json({ error: 'Error al cargar la encuesta' });
  }
});

/**
 * POST /public/:slug/respond
 * SIN auth, rate-limit 10/min por IP. Acepta respuestas anonimas o
 * con cedula opcional. Crea SurveyResponse y incrementa el contador.
 */
router.post('/public/:slug/respond', publicRespondLimiter, async (req, res) => {
  try {
    const survey = await Survey.findOne({
      where: { slug: req.params.slug, public_enabled: true }
    });
    if (!survey) {
      return res.status(404).json({ error: 'Encuesta no encontrada o no esta publica' });
    }

    // Validar ventana
    const now = new Date();
    if (survey.end_date && new Date(survey.end_date) < now) {
      return res.status(403).json({ error: 'La encuesta ya ha cerrado' });
    }
    if (survey.start_date && new Date(survey.start_date) > now) {
      return res.status(403).json({ error: 'La encuesta aun no ha iniciado' });
    }
    if (survey.status === 'CLOSED') {
      return res.status(403).json({ error: 'La encuesta esta cerrada' });
    }

    const { responses, cedula, email, phone, response_time_seconds } = req.body || {};
    if (!responses || typeof responses !== 'object') {
      return res.status(422).json({ error: 'Las respuestas son requeridas' });
    }

    // Si se provee cedula, intentamos enlazar a un Citizen existente (sin crearlo)
    let citizen_id = null;
    if (cedula && typeof cedula === 'string') {
      try {
        const { validateCedula } = require('../utils/cedula');
        const v = validateCedula(cedula);
        if (v.valid) {
          const citizen = await Citizen.findOne({ where: { cedula: v.formatted } });
          if (citizen) citizen_id = citizen.id;
        }
      } catch (_) { /* ignore - quedara como anonimo */ }
    }

    // Embebe metadata dentro del JSON `responses` con clave reservada `_meta`
    // (el modelo no tiene columna metadata separada).
    const responsesWithMeta = {
      ...responses,
      _meta: {
        source: 'public_link',
        anonymous: !citizen_id,
        provided_email: email || null,
        provided_phone: phone || null,
        submitted_at: new Date().toISOString()
      }
    };

    const responseRecord = await SurveyResponse.create({
      survey_id: survey.id,
      citizen_id: citizen_id,
      responses: responsesWithMeta,
      response_time_seconds: response_time_seconds || null,
      response_ip: req.ip || null,
      device_hash: getDeviceHash(req.headers['user-agent']),
      completed: true
    });

    // Incrementar contador (no atomic pero tolerante a races bajos)
    await survey.increment('public_response_count');

    res.status(201).json({
      message: 'Respuesta registrada exitosamente',
      response_id: responseRecord.id,
      anonymous: !citizen_id
    });
  } catch (err) {
    console.error('Error al guardar respuesta publica:', err);
    res.status(500).json({ error: 'Error al guardar la respuesta' });
  }
});

module.exports = router;
