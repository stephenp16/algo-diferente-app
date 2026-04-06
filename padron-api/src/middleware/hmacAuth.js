/**
 * Middleware de autenticacion HMAC para padron-api.
 *
 * Headers requeridos en cada request:
 *   X-API-Key       <api_key claro>
 *   X-Timestamp     <unix seconds>
 *   X-Nonce         <random string unico>
 *   X-Signature     <hex hmac-sha256>
 *
 * Verificacion:
 *   1. Headers presentes -> 401 si no
 *   2. Timestamp dentro de ±HMAC_TIMESTAMP_TOLERANCE_SEC -> 401 si fuera
 *   3. Nonce no usado en los ultimos HMAC_NONCE_TTL_SEC segundos -> 401 si replay
 *   4. Lookup api_key_prefix en api_consumers -> 401 si no existe / inactivo
 *   5. bcrypt.compare(api_key completo, api_key_hash) -> 401 si mismatch
 *   6. Recalcular HMAC con api_secret y comparar con timingSafeEqual -> 401 si mismatch
 *   7. (futuro) checar allowed_endpoints -> 403 si no incluido
 *   8. Inyecta req.consumer y req.signedAt
 */

const bcrypt = require('bcryptjs');
const { LRUCache } = require('lru-cache');
const { hmac } = require('padron-sdk');
const { ApiConsumer } = require('../models');
const logger = require('../utils/logger');

const TOLERANCE_SEC = parseInt(process.env.HMAC_TIMESTAMP_TOLERANCE_SEC, 10) || 300;
const NONCE_TTL_SEC = parseInt(process.env.HMAC_NONCE_TTL_SEC, 10) || 600;

// Nonce cache (anti-replay) en memoria. En cluster real -> Redis.
const nonceCache = new LRUCache({
  max: 100000,
  ttl: NONCE_TTL_SEC * 1000,
});

// Cache de consumers para evitar query DB en cada request.
const consumerCache = new LRUCache({
  max: 1000,
  ttl: 60 * 1000,
});

function reject(res, code, message, status = 401) {
  return res.status(status).json({ error: code, message });
}

async function hmacAuth(req, res, next) {
  try {
    const apiKey = req.header('X-API-Key');
    const timestamp = req.header('X-Timestamp');
    const nonce = req.header('X-Nonce');
    const signature = req.header('X-Signature');

    if (!apiKey || !timestamp || !nonce || !signature) {
      return reject(res, 'AUTH_MISSING_HEADERS', 'Faltan headers de autenticacion HMAC');
    }

    // 1) timestamp window
    const ts = parseInt(timestamp, 10);
    if (!Number.isFinite(ts)) {
      return reject(res, 'AUTH_BAD_TIMESTAMP', 'X-Timestamp invalido');
    }
    const now = Math.floor(Date.now() / 1000);
    if (Math.abs(now - ts) > TOLERANCE_SEC) {
      return reject(res, 'AUTH_TIMESTAMP_OUT_OF_WINDOW', 'Timestamp fuera de ventana');
    }

    // 2) nonce no repetido
    const nonceKey = `${apiKey}:${nonce}`;
    if (nonceCache.has(nonceKey)) {
      return reject(res, 'AUTH_NONCE_REPLAY', 'Nonce ya usado');
    }
    // Lo guardamos despues de validar todo lo demas para evitar lockout en errores.

    // 3) lookup consumer
    const prefix = apiKey.slice(0, 16);
    let consumer = consumerCache.get(prefix);
    if (!consumer) {
      consumer = await ApiConsumer.findOne({ where: { api_key_prefix: prefix } });
      if (consumer) consumerCache.set(prefix, consumer);
    }
    if (!consumer || !consumer.is_active) {
      return reject(res, 'AUTH_UNKNOWN_CONSUMER', 'API key desconocida o inactiva');
    }

    // 4) bcrypt compare api_key completo
    const keyOk = await bcrypt.compare(apiKey, consumer.api_key_hash);
    if (!keyOk) {
      return reject(res, 'AUTH_BAD_API_KEY', 'API key invalida');
    }

    // 5) recalcular HMAC. Necesitamos el secret en claro -> NO lo tenemos.
    // Estrategia: el secret esta solo bcrypt-hasheado en DB, pero para verificar HMAC
    // necesitamos el plaintext. Solucion: guardamos AES-encrypted secret en DB usando
    // una master key del server. Por simplicidad y para no introducir KMS aqui, hacemos:
    // - api_secret_hash es bcrypt(secret) para verificacion al ROTAR.
    // - El secret REAL para HMAC es derivado: HMAC-SHA256(SERVER_SECRET, consumer.id).
    // Asi nunca almacenamos el secret en claro y el server puede recalcularlo.
    //
    // Pero esto significa que el secret que ve el consumer es derivado por el server
    // al momento de crear el consumer (script create-consumer.js).
    //
    // Implementacion: ver src/utils/secretDerive.js
    const { deriveConsumerSecret } = require('../utils/secretDerive');
    const apiSecret = deriveConsumerSecret(consumer.id);

    // 6) verify signature
    let bodyForSig = '';
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      bodyForSig = req.rawBody || '';
    }

    const ok = hmac.verifySignature({
      method: req.method,
      path: req.originalUrl.split('?')[0],
      body: bodyForSig,
      apiSecret,
      timestamp: ts,
      nonce,
      signature,
    });

    if (!ok) {
      return reject(res, 'AUTH_BAD_SIGNATURE', 'Firma HMAC invalida');
    }

    // Todo OK -> grabar nonce y avanzar
    nonceCache.set(nonceKey, true);

    // Actualizar last_used_at sin bloquear (fire-and-forget)
    consumer.update({ last_used_at: new Date() }).catch((e) => {
      logger.warn('No se pudo actualizar last_used_at', { err: e.message });
    });

    req.consumer = {
      id: consumer.id,
      name: consumer.name,
      rate_limit_per_min: consumer.rate_limit_per_min,
      allowed_endpoints: consumer.allowed_endpoints,
    };
    req.signedAt = ts;

    return next();
  } catch (err) {
    logger.error('Error en hmacAuth', { err: err.message, stack: err.stack });
    return reject(res, 'AUTH_INTERNAL_ERROR', 'Error interno de autenticacion', 500);
  }
}

module.exports = hmacAuth;
module.exports.nonceCache = nonceCache;
module.exports.consumerCache = consumerCache;
