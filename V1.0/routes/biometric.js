const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const { Op, fn, col, literal } = require('sequelize');
const { BiometricVerification, BiometricFraudAlert, DocumentImage, Citizen, sequelize } = require('../models');
const { authenticate } = require('../middleware/auth');
const { paginate, buildPaginationMeta } = require('../utils/helpers');
const kyc = require('../services/kyc');
const storage = require('../services/storage');

// Optional rate limit en endpoint publico
let rateLimit = null;
try { rateLimit = require('express-rate-limit'); } catch (_) { /* opcional */ }
const publicCaptureLimiter = rateLimit
  ? rateLimit({ windowMs: 60 * 1000, max: 5, standardHeaders: true, legacyHeaders: false, message: { error: 'Demasiadas capturas, espere un minuto' } })
  : (req, _res, next) => next();

// Prefijo del object key dentro del storage (S3 o disco). Mantiene el formato
// historico de URLs '/uploads/biometric/<id>/<file>' para compat con DB.
const KYC_PREFIX = (process.env.KYC_STORAGE_DIR || 'uploads/biometric').replace(/^\/+/, '').replace(/\/+$/, '');

/**
 * Decodifica un dataURL base64 (data:image/jpeg;base64,XXX) o base64 plano
 * a Buffer. Devuelve null si invalido.
 */
function dataUrlToBuffer(dataUrl) {
  if (!dataUrl || typeof dataUrl !== 'string') return null;
  const m = dataUrl.match(/^data:([\w/+.-]+);base64,(.+)$/);
  const b64 = m ? m[2] : dataUrl;
  try {
    const buf = Buffer.from(b64, 'base64');
    if (buf.length < 1024) return null; // <1KB no es una foto valida
    if (buf.length > 8 * 1024 * 1024) return null; // >8MB rechazado
    return buf;
  } catch (e) {
    return null;
  }
}

/**
 * POST /api/biometric/public-capture - Endpoint publico (sin auth) usado por el
 * wizard de registro y la app movil. Acepta JSON con base64:
 *   { cedula, selfie_b64, cedula_front_b64, cedula_back_b64? }
 *
 * Si KYC_PROVIDER=none, guarda los archivos y deja la verificacion en PENDING.
 * Si KYC_PROVIDER=aws, ejecuta runFullVerification y aplica el resultado.
 */
router.post('/public-capture', publicCaptureLimiter, async (req, res) => {
  try {
    const { cedula, selfie_b64, cedula_front_b64, cedula_back_b64 } = req.body || {};
    if (!cedula) return res.status(400).json({ error: 'Cedula requerida' });
    const selfieBuf = dataUrlToBuffer(selfie_b64);
    const frontBuf  = dataUrlToBuffer(cedula_front_b64);
    if (!selfieBuf || !frontBuf) {
      return res.status(400).json({ error: 'Selfie y foto de cedula (frente) son requeridas y deben estar en base64 valido' });
    }
    const backBuf = cedula_back_b64 ? dataUrlToBuffer(cedula_back_b64) : null;

    // Buscar el ciudadano por cedula
    const citizen = await Citizen.findOne({ where: { cedula } });
    if (!citizen) return res.status(404).json({ error: 'Ciudadano no encontrado. Completa el registro primero.' });

    // Guardar archivos via storage adapter (S3 o disco) con sha256 en el nombre
    const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex').slice(0, 16);
    const selfieKey = `${KYC_PREFIX}/${citizen.id}/selfie_${sha(selfieBuf)}.jpg`;
    const frontKey  = `${KYC_PREFIX}/${citizen.id}/front_${sha(frontBuf)}.jpg`;
    await storage.putBuffer(selfieKey, selfieBuf, 'image/jpeg');
    await storage.putBuffer(frontKey, frontBuf, 'image/jpeg');
    let backKey = null;
    if (backBuf) {
      backKey = `${KYC_PREFIX}/${citizen.id}/back_${sha(backBuf)}.jpg`;
      await storage.putBuffer(backKey, backBuf, 'image/jpeg');
    }

    // URL servida al cliente. En local mode = '/uploads/<key>', en S3 mode tambien
    // empieza con '/uploads/' y el server intercepta para redirigir a signed URL.
    const selfieUrl = '/uploads/' + selfieKey;
    const frontUrl  = '/uploads/' + frontKey;
    const backUrl   = backKey ? '/uploads/' + backKey : null;

    // Crear o reusar BiometricVerification
    const expectedName = ((citizen.full_name || '') + ' ' + (citizen.last_name || '')).trim();
    let verification = await BiometricVerification.findOne({ where: { citizen_id: citizen.id } });
    if (!verification) {
      verification = await BiometricVerification.create({
        citizen_id: citizen.id,
        document_type: 'cedula',
        document_number: cedula,
        verification_status: 'PENDING',
        selfie_url: selfieUrl,
        ocr_photo_url: frontUrl
      });
    } else {
      await verification.update({
        verification_status: 'PENDING',
        selfie_url: selfieUrl,
        ocr_photo_url: frontUrl
      });
    }

    // Registrar imagenes en document_images si el modelo existe.
    // file_path almacena el storage key (no un path de disco) para que sea portable.
    try {
      await DocumentImage.bulkCreate([
        { verification_id: verification.id, image_type: 'selfie', file_path: selfieKey, file_hash: sha(selfieBuf) },
        { verification_id: verification.id, image_type: 'cedula_front', file_path: frontKey, file_hash: sha(frontBuf) },
        ...(backBuf ? [{ verification_id: verification.id, image_type: 'cedula_back', file_path: backKey, file_hash: sha(backBuf) }] : [])
      ], { ignoreDuplicates: true });
    } catch (e) { /* ignore si modelo no compatible */ }

    // Si el provider esta activado, correr verificacion completa
    let kycResult = null;
    if (kyc.isEnabled()) {
      try {
        kycResult = await kyc.runFullVerification({
          selfieBuffer: selfieBuf,
          idFrontBuffer: frontBuf,
          idBackBuffer: backBuf,
          expectedName
        });
        await verification.update({
          verification_status: kycResult.status,
          ocr_name: kycResult.ocr && kycResult.ocr.firstName,
          ocr_last_name: kycResult.ocr && kycResult.ocr.lastName,
          ocr_birth_date: kycResult.ocr && kycResult.ocr.birthDate,
          ocr_confidence: kycResult.scores.ocr,
          liveness_score: kycResult.scores.liveness,
          face_match_score: kycResult.scores.faceMatch,
          verified_at: kycResult.status === 'VERIFIED' ? new Date() : null,
          rejection_notes: kycResult.alerts.length ? JSON.stringify(kycResult.alerts) : null
        });
        // Crear fraud alerts por cada problema serio
        for (const alert of kycResult.alerts) {
          if (['FACE_MISMATCH', 'LIVENESS_FAILED', 'NAME_MISMATCH'].includes(alert.type)) {
            try {
              await BiometricFraudAlert.create({
                verification_id: verification.id,
                alert_type: alert.type,
                risk_level: alert.type === 'FACE_MISMATCH' ? 'HIGH' : 'MEDIUM',
                description: alert.message,
                resolved: false
              });
            } catch (_) {}
          }
        }
      } catch (e) {
        console.error('[biometric public-capture] kyc error:', e.message);
      }
    }

    // Sincronizar el biometric_status del Citizen
    await citizen.update({
      biometric_verification_id: verification.id,
      biometric_status: verification.verification_status
    });

    res.json({
      ok: true,
      verification_id: verification.id,
      status: verification.verification_status,
      provider: kyc.providerName(),
      kyc_enabled: kyc.isEnabled(),
      scores: kycResult ? kycResult.scores : null,
      alerts: kycResult ? kycResult.alerts : []
    });
  } catch (err) {
    console.error('[biometric public-capture] error:', err);
    res.status(500).json({ error: err.message || 'Error en captura biometrica' });
  }
});

// Todas las rutas siguientes requieren autenticacion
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
