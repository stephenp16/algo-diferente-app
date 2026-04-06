/**
 * Validacion de Cedula Dominicana.
 *
 * Este archivo se mantiene como punto de entrada para todo el codigo existente que
 * importa { validateCedula, formatCedula } desde aqui. La implementacion real vive
 * en padron-sdk para garantizar UNA SOLA fuente de verdad en todo el monorepo.
 *
 * Uso (sin cambios respecto al codigo previo):
 *   const { validateCedula, formatCedula } = require('../utils/cedula');
 */
const { validateCedula, formatCedula, normalizeCedula } = require('padron-sdk').cedula;

module.exports = { validateCedula, formatCedula, normalizeCedula };
