/**
 * padron-sdk: cliente Node.js + helpers compartidos para el padron-api.
 *
 * Este paquete es la UNICA fuente de verdad para:
 *   - validacion de cedula DR (Luhn variant)
 *   - firma HMAC de requests al padron-api
 *   - cliente HTTP server-side al padron-api
 *
 * Consumido por:
 *   - V1.0/ (Algo Diferente backend, server-side)
 *   - padron-api/ (para validar cedulas en endpoints, no para self-call)
 *   - apps futuras server-side
 *
 * NO consumido por bundles cliente (browser, movil) por exposicion de apiSecret.
 */

const cedula = require('./cedula');
const errors = require('./errors');
const hmac = require('./hmac');
const { PadronClient } = require('./client');

module.exports = {
  PadronClient,
  cedula,
  hmac,
  errors,
  // re-exports planos para conveniencia
  validateCedula: cedula.validateCedula,
  formatCedula: cedula.formatCedula,
  normalizeCedula: cedula.normalizeCedula,
};
