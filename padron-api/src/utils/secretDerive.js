/**
 * Derivacion determinista del api_secret de un consumer a partir de un master secret del server.
 *
 * Ventaja: el server NO almacena ningun secret en claro. Solo almacena el master en env var.
 * El secret que ve el consumer se calcula al crear el consumer (script create-consumer.js)
 * usando esta misma funcion. En cada request HMAC, el server lo recalcula con el consumer.id
 * para verificar.
 *
 * Rotacion: para rotar un secret, basta con regenerar el consumer (nuevo UUID -> nuevo secret derivado).
 *
 * El master secret debe vivir en env var PADRON_MASTER_SECRET y rotarse fuera de banda.
 */

const crypto = require('crypto');

function getMasterSecret() {
  const m = process.env.PADRON_MASTER_SECRET;
  if (!m || m.length < 32) {
    throw new Error(
      'PADRON_MASTER_SECRET es requerido (>= 32 chars). Generar con: node -e "console.log(require(\\"crypto\\").randomBytes(48).toString(\\"hex\\"))"'
    );
  }
  return m;
}

function deriveConsumerSecret(consumerId) {
  if (!consumerId) throw new Error('consumerId requerido');
  return crypto
    .createHmac('sha256', getMasterSecret())
    .update(`padron-api:consumer:${consumerId}`)
    .digest('hex');
}

module.exports = { deriveConsumerSecret, getMasterSecret };
