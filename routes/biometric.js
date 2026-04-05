const express = require('express');
const router = express.Router();
const { Op, fn, col, literal } = require('sequelize');
const { BiometricVerification, BiometricFraudAlert, DocumentImage, Citizen, sequelize } = require('../models');
const { authenticate } = require('../middleware/auth');
const { paginate, buildPaginationMeta } = require('../utils/helpers');

// Todas las rutas requieren autenticacion
router.use(authenticate);

// GET / - Listar verificaciones con paginacion y filtro por estado
router.get('/', async (req, res) => {
  try {
    const { page = 1, limit = 20, status } = req.query;
    const where = {};

    if (status) where.verification_status = status;

    const { count, rows } = await BiometricVerification.findAndCountAll({
      where,
      ...paginate({}, { page, limit }),
      include: [{ model: Citizen, attributes: ['id', 'cedula', 'full_name', 'last_name'] }],
      order: [['createdAt', 'DESC']]
    });

    res.json({
      data: rows,
      pagination: buildPaginationMeta(count, page, limit)
    });
  } catch (err) {
    console.error('Error al listar verificaciones:', err);
    res.status(500).json({ error: 'Error al obtener las verificaciones biometricas' });
  }
});

// GET /fraud-alerts - Listar alertas de fraude (definida antes de /:id para evitar conflicto)
router.get('/fraud-alerts', async (req, res) => {
  try {
    const { page = 1, limit = 20, risk_level } = req.query;
    const where = {};

    if (risk_level) where.risk_level = risk_level;

    const { count, rows } = await BiometricFraudAlert.findAndCountAll({
      where,
      ...paginate({}, { page, limit }),
      include: [{ model: BiometricVerification, attributes: ['id', 'citizen_id', 'verification_status'] }],
      order: [['createdAt', 'DESC']]
    });

    res.json({
      data: rows,
      pagination: buildPaginationMeta(count, page, limit)
    });
  } catch (err) {
    console.error('Error al listar alertas de fraude:', err);
    res.status(500).json({ error: 'Error al obtener las alertas de fraude' });
  }
});

// GET /stats - Estadisticas de verificaciones
router.get('/stats', async (req, res) => {
  try {
    const [
      total,
      byStatus,
      avgScores,
      fraudAlertsByType
    ] = await Promise.all([
      BiometricVerification.count(),
      BiometricVerification.findAll({
        attributes: ['verification_status', [fn('COUNT', col('id')), 'count']],
        group: ['verification_status'],
        raw: true
      }),
      BiometricVerification.findOne({
        attributes: [
          [fn('AVG', col('ocr_confidence')), 'avg_ocr_confidence'],
          [fn('AVG', col('liveness_score')), 'avg_liveness_score'],
          [fn('AVG', col('face_match_score')), 'avg_face_match_score']
        ],
        raw: true
      }),
      BiometricFraudAlert.findAll({
        attributes: [
          'alert_type',
          'risk_level',
          [fn('COUNT', col('id')), 'count']
        ],
        group: ['alert_type', 'risk_level'],
        raw: true
      })
    ]);

    res.json({
      data: {
        total,
        by_status: byStatus,
        avg_scores: {
          ocr_confidence: avgScores ? parseFloat(avgScores.avg_ocr_confidence) || 0 : 0,
          liveness_score: avgScores ? parseFloat(avgScores.avg_liveness_score) || 0 : 0,
          face_match_score: avgScores ? parseFloat(avgScores.avg_face_match_score) || 0 : 0
        },
        fraud_alerts_by_type: fraudAlertsByType
      }
    });
  } catch (err) {
    console.error('Error al obtener estadisticas:', err);
    res.status(500).json({ error: 'Error al obtener estadisticas de verificaciones' });
  }
});

// GET /:id - Obtener verificacion por ID con alertas de fraude e imagenes
router.get('/:id', async (req, res) => {
  try {
    const verification = await BiometricVerification.findByPk(req.params.id, {
      include: [
        { model: Citizen, attributes: ['id', 'cedula', 'full_name', 'last_name', 'email'] },
        { model: BiometricFraudAlert },
        { model: DocumentImage,  }
      ]
    });

    if (!verification) {
      return res.status(404).json({ error: 'Verificacion no encontrada' });
    }

    res.json({ data: verification });
  } catch (err) {
    console.error('Error al obtener verificacion:', err);
    res.status(500).json({ error: 'Error al obtener la verificacion biometrica' });
  }
});

// POST / - Crear solicitud de verificacion con imagen de documento
router.post('/', async (req, res) => {
  try {
    const {
      citizen_id, document_type, document_number, document_hash,
      ocr_name, ocr_last_name, ocr_birth_date, ocr_photo_url, ocr_confidence,
      selfie_url, liveness_score, face_match_score,
      document_image
    } = req.body;

    if (!citizen_id || !document_type) {
      return res.status(400).json({ error: 'citizen_id y tipo de documento son requeridos' });
    }

    // Verificar que el ciudadano existe
    const citizen = await Citizen.findByPk(citizen_id);
    if (!citizen) {
      return res.status(404).json({ error: 'Ciudadano no encontrado' });
    }

    // Verificar si ya existe una verificacion para este ciudadano
    const existing = await BiometricVerification.findOne({ where: { citizen_id } });
    if (existing) {
      return res.status(409).json({ error: 'Ya existe una verificacion para este ciudadano' });
    }

    const verification = await BiometricVerification.create({
      citizen_id,
      document_type,
      document_number,
      document_hash,
      ocr_name,
      ocr_last_name,
      ocr_birth_date,
      ocr_photo_url,
      ocr_confidence,
      selfie_url,
      liveness_score,
      face_match_score,
      verification_status: 'PENDING'
    });

    // Crear imagen de documento si se proporciona
    if (document_image) {
      await DocumentImage.create({
        verification_id: verification.id,
        type: document_image.type || 'DOCUMENT_FRONT',
        file_path: document_image.file_path,
        file_url: document_image.file_url,
        size_bytes: document_image.size_bytes,
        mime_type: document_image.mime_type
      });
    }

    const result = await BiometricVerification.findByPk(verification.id, {
      include: [{ model: DocumentImage,  }]
    });

    res.status(201).json({
      message: 'Solicitud de verificacion creada exitosamente',
      data: result
    });
  } catch (err) {
    console.error('Error al crear verificacion:', err);
    res.status(500).json({ error: 'Error al crear la solicitud de verificacion' });
  }
});

// PUT /:id/verify - Administrador verifica o rechaza
router.put('/:id/verify', async (req, res) => {
  try {
    const verification = await BiometricVerification.findByPk(req.params.id);
    if (!verification) {
      return res.status(404).json({ error: 'Verificacion no encontrada' });
    }

    const { verification_status, rejection_notes } = req.body;

    if (!verification_status || !['VERIFIED', 'REJECTED'].includes(verification_status)) {
      return res.status(400).json({ error: 'Estado debe ser VERIFIED o REJECTED' });
    }

    if (verification_status === 'REJECTED' && !rejection_notes) {
      return res.status(400).json({ error: 'Las notas de rechazo son requeridas al rechazar una verificacion' });
    }

    const updateData = {
      verification_status,
      verifier_user_id: req.user.id,
      verified_at: new Date()
    };

    if (rejection_notes) {
      updateData.rejection_notes = rejection_notes;
    }

    await verification.update(updateData);

    res.json({
      message: `Verificacion ${verification_status === 'VERIFIED' ? 'aprobada' : 'rechazada'} exitosamente`,
      data: verification
    });
  } catch (err) {
    console.error('Error al verificar:', err);
    res.status(500).json({ error: 'Error al procesar la verificacion' });
  }
});

// PUT /fraud-alerts/:id/review - Administrador revisa alerta de fraude
router.put('/fraud-alerts/:id/review', async (req, res) => {
  try {
    const alert = await BiometricFraudAlert.findByPk(req.params.id);
    if (!alert) {
      return res.status(404).json({ error: 'Alerta de fraude no encontrada' });
    }

    const { details } = req.body;

    await alert.update({
      reviewed_by: req.user.id,
      review_date: new Date(),
      details: { ...alert.details, review_notes: details }
    });

    res.json({
      message: 'Alerta de fraude revisada exitosamente',
      data: alert
    });
  } catch (err) {
    console.error('Error al revisar alerta de fraude:', err);
    res.status(500).json({ error: 'Error al revisar la alerta de fraude' });
  }
});

module.exports = router;
