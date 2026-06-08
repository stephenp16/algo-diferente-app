/**
 * Almacenamiento de imagenes SENSIBLES (fotos de cedula) en S3 PRIVADO.
 *
 * Las cedulas son PII bajo la Ley 172-13: NUNCA deben ir al /uploads publico que
 * sirve express.static. Por eso este servicio sube a un bucket S3 privado y entrega
 * URLs prefirmadas de corta duracion para que SOLO un admin autenticado las vea.
 *
 * Requiere:
 *   - S3_UPLOADS_BUCKET   (ej: algodiferente-uploads-prod)
 *   - Credenciales AWS: el IAM role del entorno EB (recomendado) o AWS_ACCESS_KEY_ID/SECRET
 *   - npm install @aws-sdk/client-s3 @aws-sdk/s3-request-presigner
 *
 * Degrada con gracia: si el SDK o el bucket no estan configurados, isEnabled() === false
 * y los endpoints que dependen de imagenes responden 503 (en vez de guardar PII insegura).
 */
const { v4: uuidv4 } = require('uuid');

let S3Client, PutObjectCommand, GetObjectCommand, getSignedUrl;
try {
  ({ S3Client, PutObjectCommand, GetObjectCommand } = require('@aws-sdk/client-s3'));
  ({ getSignedUrl } = require('@aws-sdk/s3-request-presigner'));
} catch (e) {
  console.warn('[imageStorage] @aws-sdk/client-s3 no instalado. La subida de cedulas estara deshabilitada.');
}

const BUCKET = process.env.S3_UPLOADS_BUCKET || null;
const region = process.env.AWS_REGION || 'us-east-1';
// Si no hay claves explicitas, el SDK usa el IAM role del entorno EB (lo recomendado).
const credentials = (process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY)
  ? { accessKeyId: process.env.AWS_ACCESS_KEY_ID, secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY }
  : undefined;

const client = (S3Client && BUCKET) ? new S3Client({ region, credentials }) : null;

const EXT_BY_MIME = { 'image/jpeg': 'jpg', 'image/jpg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

function isEnabled() {
  return Boolean(client && BUCKET);
}

/**
 * Sube un buffer de imagen a S3 privado. Devuelve la KEY (no una URL publica).
 * @param {Buffer} buffer    contenido de la imagen
 * @param {string} mimetype  ej: 'image/jpeg'
 * @param {string} prefix    ej: 'cedulas/<slug>'
 * @param {string} label     ej: 'front' | 'back'
 * @returns {Promise<string>} la S3 key
 */
async function putImage(buffer, mimetype, prefix, label) {
  if (!isEnabled()) {
    const err = new Error('Almacenamiento de imagenes (S3) no configurado');
    err.code = 'STORAGE_NOT_CONFIGURED';
    throw err;
  }
  const ext = EXT_BY_MIME[mimetype] || 'bin';
  const safePrefix = String(prefix || 'cedulas').replace(/[^a-zA-Z0-9/_-]/g, '_');
  const key = `${safePrefix}/${label}-${uuidv4()}.${ext}`;
  await client.send(new PutObjectCommand({
    Bucket: BUCKET,
    Key: key,
    Body: buffer,
    ContentType: mimetype,
    ServerSideEncryption: 'AES256'
    // SIN ACL public-read: el objeto queda privado.
  }));
  return key;
}

/**
 * Genera una URL prefirmada de lectura (corta duracion) para que un admin vea la imagen.
 * @param {string} key                 la S3 key guardada
 * @param {number} expiresInSeconds    default 300s
 * @returns {Promise<string|null>}
 */
async function getViewUrl(key, expiresInSeconds = 300) {
  if (!isEnabled() || !key) return null;
  return getSignedUrl(client, new GetObjectCommand({ Bucket: BUCKET, Key: key }), { expiresIn: expiresInSeconds });
}

module.exports = { isEnabled, putImage, getViewUrl, BUCKET };
