/**
 * Storage adapter: S3 cuando AWS_S3_BUCKET esta definido, sino disco local.
 *
 * Contrato:
 *   - putBuffer(key, buffer, contentType) -> { key, url } donde url = '/uploads/<key>'
 *   - getServeUrl(key) -> URL servible (signed en S3 mode, ruta relativa en local)
 *   - deleteObject(key)
 *   - localPath(key) -> path absoluto en disco (solo modo local)
 *   - isS3() -> boolean
 *
 * El URL que persistimos en DB es siempre '/uploads/<key>'. En local mode,
 * express.static('uploads') lo sirve directo. En S3 mode, server.js intercepta
 * /uploads/* y redirige (302) a una signed URL temporal.
 */

let s3Sdk = null;
try {
  s3Sdk = {
    ...require('@aws-sdk/client-s3'),
    getSignedUrl: require('@aws-sdk/s3-request-presigner').getSignedUrl
  };
} catch (_) {
  // SDK no instalado - solo modo local
}

const fs = require('fs');
const path = require('path');

const BUCKET = process.env.AWS_S3_BUCKET || '';
const REGION = process.env.AWS_S3_REGION || process.env.AWS_REGION || 'us-east-1';
const UPLOAD_DIR = process.env.UPLOAD_DIR || 'uploads';
const SIGNED_URL_TTL = parseInt(process.env.S3_SIGNED_URL_TTL_SEC, 10) || 3600;

const useS3 = Boolean(BUCKET && s3Sdk);

let s3Client = null;
if (useS3) {
  const cfg = { region: REGION };
  if (process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY) {
    cfg.credentials = {
      accessKeyId: process.env.AWS_ACCESS_KEY_ID,
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY
    };
  }
  s3Client = new s3Sdk.S3Client(cfg);
  console.log(`[storage] S3 mode activo (bucket=${BUCKET}, region=${REGION})`);
} else {
  if (BUCKET && !s3Sdk) {
    console.warn('[storage] AWS_S3_BUCKET definido pero @aws-sdk/client-s3 no instalado - usando disco local');
  }
  console.log(`[storage] Local FS mode (UPLOAD_DIR=${UPLOAD_DIR})`);
}

function ensureDir(dir) {
  try { fs.mkdirSync(dir, { recursive: true }); } catch (_) {}
}

function normalizeKey(key) {
  // Quita slashes iniciales y resuelve "../" para evitar path traversal en local mode
  const cleaned = String(key).replace(/^\/+/, '').replace(/\\/g, '/');
  if (cleaned.split('/').some(seg => seg === '..' || seg === '.')) {
    throw new Error('Storage key invalido');
  }
  return cleaned;
}

async function putBuffer(key, buffer, contentType) {
  const k = normalizeKey(key);
  if (useS3) {
    await s3Client.send(new s3Sdk.PutObjectCommand({
      Bucket: BUCKET,
      Key: k,
      Body: buffer,
      ContentType: contentType || 'application/octet-stream'
    }));
  } else {
    const fullPath = path.join(UPLOAD_DIR, k);
    ensureDir(path.dirname(fullPath));
    fs.writeFileSync(fullPath, buffer);
  }
  return { key: k, url: '/uploads/' + k };
}

async function getServeUrl(key) {
  const k = normalizeKey(key);
  if (useS3) {
    return s3Sdk.getSignedUrl(s3Client, new s3Sdk.GetObjectCommand({
      Bucket: BUCKET,
      Key: k
    }), { expiresIn: SIGNED_URL_TTL });
  }
  return '/uploads/' + k;
}

async function deleteObject(key) {
  const k = normalizeKey(key);
  if (useS3) {
    await s3Client.send(new s3Sdk.DeleteObjectCommand({ Bucket: BUCKET, Key: k }));
  } else {
    const fullPath = path.join(UPLOAD_DIR, k);
    try { fs.unlinkSync(fullPath); } catch (_) {}
  }
}

function localPath(key) {
  if (useS3) throw new Error('localPath() no disponible en modo S3');
  return path.resolve(UPLOAD_DIR, normalizeKey(key));
}

module.exports = {
  putBuffer,
  getServeUrl,
  deleteObject,
  localPath,
  isS3: () => useS3,
  bucket: BUCKET,
  region: REGION
};
