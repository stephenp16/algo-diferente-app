/**
 * KYC Service - Interfaz unificada para verificacion biometrica.
 *
 * Provider seleccionado por env var KYC_PROVIDER:
 *   - 'none' (default): kyc-noop, captura + guarda como PENDING sin ML
 *   - 'aws':            kyc-aws, AWS Rekognition (face match + liveness) + Textract (OCR)
 *
 * Todas las implementaciones exportan:
 *   - ocrCedula(buffer) -> { dni, firstName, lastName, birthDate, gender, confidence }
 *   - detectFaces(buffer) -> { faceCount, boundingBox }
 *   - compareFaces(selfieBuf, idPhotoBuf) -> { similarity, match }
 *   - checkLiveness(selfieBuf) -> { isLive, confidence }
 *   - isEnabled() -> boolean
 *   - providerName() -> string
 */
const provider = (process.env.KYC_PROVIDER || 'none').toLowerCase();

let impl;
try {
  if (provider === 'aws') {
    impl = require('./kyc-aws');
  } else {
    impl = require('./kyc-noop');
  }
} catch (e) {
  console.warn('[kyc] No se pudo cargar provider "' + provider + '", usando kyc-noop. Razon:', e.message);
  impl = require('./kyc-noop');
}

// Thresholds (ajustables sin redeploy)
const THRESHOLDS = {
  similarity: parseFloat(process.env.KYC_SIMILARITY_THRESHOLD || '85'),
  liveness: parseFloat(process.env.KYC_LIVENESS_THRESHOLD || '0.8'),
  ocrConfidence: parseFloat(process.env.KYC_OCR_CONFIDENCE_THRESHOLD || '0.7')
};

/**
 * Procesa una verificacion completa: OCR + face detect + liveness + face match.
 * Devuelve un score agregado y el status sugerido.
 *
 * @param {object} input - { selfieBuffer, idFrontBuffer, idBackBuffer?, expectedName? }
 * @returns {Promise<{status, scores, alerts, ocr}>}
 */
async function runFullVerification(input) {
  const result = {
    status: 'PENDING',
    scores: { ocr: null, liveness: null, faceMatch: null },
    alerts: [],
    ocr: null
  };

  if (!impl.isEnabled()) {
    result.alerts.push({ type: 'PROVIDER_DISABLED', message: 'KYC automatico no esta configurado, requiere revision manual.' });
    return result;
  }

  // 1. OCR de la cedula
  try {
    const ocr = await impl.ocrCedula(input.idFrontBuffer);
    result.ocr = ocr;
    result.scores.ocr = ocr.confidence;
    if (ocr.confidence < THRESHOLDS.ocrConfidence) {
      result.alerts.push({ type: 'LOW_OCR_CONFIDENCE', message: 'OCR con baja confianza: ' + ocr.confidence });
    }
    if (input.expectedName && ocr.firstName) {
      const a = (ocr.firstName + ' ' + (ocr.lastName || '')).toLowerCase().trim();
      const b = input.expectedName.toLowerCase().trim();
      if (!a.includes(b.split(' ')[0]) && !b.includes(a.split(' ')[0])) {
        result.alerts.push({ type: 'NAME_MISMATCH', message: 'Nombre OCR no coincide con padron: ' + a + ' vs ' + b });
      }
    }
  } catch (e) {
    result.alerts.push({ type: 'OCR_ERROR', message: e.message });
  }

  // 2. Liveness sobre selfie
  try {
    const live = await impl.checkLiveness(input.selfieBuffer);
    result.scores.liveness = live.confidence;
    if (!live.isLive || live.confidence < THRESHOLDS.liveness) {
      result.alerts.push({ type: 'LIVENESS_FAILED', message: 'Liveness check fallo: ' + live.confidence });
    }
  } catch (e) {
    result.alerts.push({ type: 'LIVENESS_ERROR', message: e.message });
  }

  // 3. Face match selfie vs cedula
  try {
    const match = await impl.compareFaces(input.selfieBuffer, input.idFrontBuffer);
    result.scores.faceMatch = match.similarity;
    if (!match.match || match.similarity < THRESHOLDS.similarity) {
      result.alerts.push({ type: 'FACE_MISMATCH', message: 'Face match score: ' + match.similarity });
    }
  } catch (e) {
    result.alerts.push({ type: 'FACE_MATCH_ERROR', message: e.message });
  }

  // Decision agregada
  if (result.alerts.length === 0) {
    result.status = 'VERIFIED';
  } else {
    const hard = result.alerts.some(a => a.type === 'OCR_ERROR' || a.type === 'LIVENESS_ERROR' || a.type === 'FACE_MATCH_ERROR');
    result.status = hard ? 'REJECTED' : 'PENDING';
  }

  return result;
}

module.exports = {
  ocrCedula:   (buf) => impl.ocrCedula(buf),
  detectFaces: (buf) => impl.detectFaces(buf),
  compareFaces:(s, i) => impl.compareFaces(s, i),
  checkLiveness:(buf) => impl.checkLiveness(buf),
  isEnabled:   () => impl.isEnabled(),
  providerName:() => impl.providerName(),
  runFullVerification,
  THRESHOLDS
};
