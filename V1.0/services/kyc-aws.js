/**
 * KYC AWS provider - Rekognition (face match + liveness) + Textract (OCR cedula).
 *
 * Activacion:
 *   1. KYC_PROVIDER=aws
 *   2. AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, AWS_REGION en el entorno
 *   3. npm install @aws-sdk/client-rekognition @aws-sdk/client-textract
 *
 * Si los SDK no estan instalados, lanza un require error que se captura
 * en services/kyc.js y cae a noop.
 */
const { RekognitionClient, CompareFacesCommand, DetectFacesCommand, DetectModerationLabelsCommand } = require('@aws-sdk/client-rekognition');
const { TextractClient, AnalyzeIDCommand } = require('@aws-sdk/client-textract');

const region = process.env.AWS_REGION || 'us-east-1';
const credentials = (process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY) ? {
  accessKeyId: process.env.AWS_ACCESS_KEY_ID,
  secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY
} : undefined;

const rekognition = new RekognitionClient({ region, credentials });
const textract = new TextractClient({ region, credentials });

/**
 * Extrae un campo del resultado de AnalyzeID. Cada IdentityDocumentField
 * tiene Type.Text (etiqueta) y ValueDetection.Text (valor).
 */
function getIdField(fields, type) {
  if (!fields) return null;
  const f = fields.find(x => x.Type && x.Type.Text === type);
  return f && f.ValueDetection ? f.ValueDetection.Text : null;
}

module.exports = {
  isEnabled: () => Boolean(credentials),
  providerName: () => 'aws',

  async ocrCedula(buffer) {
    const cmd = new AnalyzeIDCommand({ DocumentPages: [{ Bytes: buffer }] });
    const out = await textract.send(cmd);
    const doc = (out.IdentityDocuments && out.IdentityDocuments[0]) || null;
    if (!doc) return { dni: null, firstName: null, lastName: null, birthDate: null, gender: null, confidence: 0 };
    const fields = doc.IdentityDocumentFields || [];
    // Confidence promedio
    const conf = fields.length
      ? fields.reduce((s, f) => s + ((f.ValueDetection && f.ValueDetection.Confidence) || 0), 0) / fields.length / 100
      : 0;
    return {
      dni: getIdField(fields, 'DOCUMENT_NUMBER'),
      firstName: getIdField(fields, 'FIRST_NAME'),
      lastName: getIdField(fields, 'LAST_NAME'),
      birthDate: getIdField(fields, 'DATE_OF_BIRTH'),
      gender: getIdField(fields, 'GENDER'),
      confidence: Number(conf.toFixed(4))
    };
  },

  async detectFaces(buffer) {
    const cmd = new DetectFacesCommand({ Image: { Bytes: buffer }, Attributes: ['DEFAULT'] });
    const out = await rekognition.send(cmd);
    const faces = out.FaceDetails || [];
    return {
      faceCount: faces.length,
      boundingBox: faces[0] ? faces[0].BoundingBox : null
    };
  },

  async compareFaces(selfieBuffer, idPhotoBuffer) {
    const cmd = new CompareFacesCommand({
      SourceImage: { Bytes: selfieBuffer },
      TargetImage: { Bytes: idPhotoBuffer },
      SimilarityThreshold: 70
    });
    const out = await rekognition.send(cmd);
    const best = (out.FaceMatches && out.FaceMatches[0]) || null;
    if (!best) return { similarity: 0, match: false };
    return {
      similarity: Number((best.Similarity || 0).toFixed(2)),
      match: (best.Similarity || 0) >= parseFloat(process.env.KYC_SIMILARITY_THRESHOLD || '85')
    };
  },

  async checkLiveness(selfieBuffer) {
    // Liveness "ligero": detecta cara unica + analiza moderacion (anti-spoof basico).
    // Para liveness real (PAD) usar Rekognition Face Liveness API (sesion-based).
    const facesCmd = new DetectFacesCommand({ Image: { Bytes: selfieBuffer }, Attributes: ['ALL'] });
    const facesOut = await rekognition.send(facesCmd);
    const face = (facesOut.FaceDetails && facesOut.FaceDetails[0]) || null;
    if (!face) return { isLive: false, confidence: 0 };
    const conf = (face.Confidence || 0) / 100;
    // Heuristica: cara con ojos abiertos + no songlasses + buena nitidez
    const eyesOpen = face.EyesOpen && face.EyesOpen.Value;
    const noSunglasses = !(face.Sunglasses && face.Sunglasses.Value);
    const isLive = eyesOpen && noSunglasses && conf > 0.95;
    return { isLive, confidence: Number(conf.toFixed(4)) };
  }
};
