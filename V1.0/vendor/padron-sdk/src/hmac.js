/**
 * Helpers de firma HMAC para autenticar requests al padron-api.
 *
 * Esquema:
 *   stringToSign = method + "\n" + path + "\n" + timestamp + "\n" + nonce + "\n" + sha256(body)
 *   signature   = HMAC-SHA256(secret, stringToSign) en hex
 *
 * Headers que se envian:
 *   X-API-Key       <api_key>
 *   X-Timestamp     <unix_seconds>
 *   X-Nonce         <random hex>
 *   X-Signature     <hex>
 */

const crypto = require('crypto');

function sha256Hex(input) {
  return crypto.createHash('sha256').update(input || '', 'utf8').digest('hex');
}

function buildStringToSign({ method, path, timestamp, nonce, body }) {
  const bodyString = body == null ? '' : (typeof body === 'string' ? body : JSON.stringify(body));
  const bodyHash = sha256Hex(bodyString);
  return [method.toUpperCase(), path, String(timestamp), nonce, bodyHash].join('\n');
}

function signRequest({ method, path, body, apiSecret, timestamp, nonce }) {
  const ts = timestamp || Math.floor(Date.now() / 1000);
  const nc = nonce || crypto.randomBytes(16).toString('hex');
  const stringToSign = buildStringToSign({ method, path, timestamp: ts, nonce: nc, body });
  const signature = crypto.createHmac('sha256', apiSecret).update(stringToSign, 'utf8').digest('hex');
  return { signature, timestamp: ts, nonce: nc };
}

function verifySignature({ method, path, body, apiSecret, timestamp, nonce, signature }) {
  const stringToSign = buildStringToSign({ method, path, timestamp, nonce, body });
  const expected = crypto.createHmac('sha256', apiSecret).update(stringToSign, 'utf8').digest('hex');
  if (expected.length !== signature.length) return false;
  return crypto.timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(signature, 'hex'));
}

module.exports = {
  sha256Hex,
  buildStringToSign,
  signRequest,
  verifySignature,
};
