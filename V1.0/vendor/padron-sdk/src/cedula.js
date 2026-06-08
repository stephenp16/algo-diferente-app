/**
 * Validacion de Cedula Dominicana (Republica Dominicana).
 * Formato: XXX-XXXXXXX-X (11 digitos).
 * Algoritmo: variante Luhn con pesos [1,2,1,2,1,2,1,2,1,2].
 *
 * Esta es la UNICA fuente de verdad de validacion de cedula en todo el monorepo.
 * V1.0/utils/cedula.js, padron-api y la app movil deben importar desde aqui.
 */

function validateCedula(cedula) {
  if (cedula === null || cedula === undefined) {
    return { valid: false, error: 'Cedula requerida' };
  }

  const clean = String(cedula).replace(/[-\s]/g, '');

  if (!/^\d{11}$/.test(clean)) {
    return { valid: false, error: 'La cedula debe tener 11 digitos' };
  }

  const weights = [1, 2, 1, 2, 1, 2, 1, 2, 1, 2];
  let sum = 0;

  for (let i = 0; i < 10; i++) {
    let product = parseInt(clean[i], 10) * weights[i];
    if (product >= 10) {
      product = Math.floor(product / 10) + (product % 10);
    }
    sum += product;
  }

  const checkDigit = (10 - (sum % 10)) % 10;
  const lastDigit = parseInt(clean[10], 10);

  if (checkDigit !== lastDigit) {
    return { valid: false, error: 'Digito verificador invalido' };
  }

  return {
    valid: true,
    formatted: `${clean.slice(0, 3)}-${clean.slice(3, 10)}-${clean.slice(10)}`,
    raw: clean,
  };
}

function formatCedula(cedula) {
  const clean = String(cedula || '').replace(/[-\s]/g, '');
  if (clean.length !== 11) return cedula;
  return `${clean.slice(0, 3)}-${clean.slice(3, 10)}-${clean.slice(10)}`;
}

function normalizeCedula(cedula) {
  return String(cedula || '').replace(/[-\s]/g, '');
}

module.exports = {
  validateCedula,
  formatCedula,
  normalizeCedula,
};
