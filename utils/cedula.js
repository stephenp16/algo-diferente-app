/**
 * Dominican Republic Cedula Validation
 * Format: XXX-XXXXXXX-X (11 digits)
 * Uses Luhn algorithm variant for checksum validation
 */

const validateCedula = (cedula) => {
  if (!cedula) return { valid: false, error: 'Cedula requerida' };

  // Remove dashes and spaces
  const clean = cedula.replace(/[-\s]/g, '');

  // Must be exactly 11 digits
  if (!/^\d{11}$/.test(clean)) {
    return { valid: false, error: 'La cedula debe tener 11 digitos' };
  }

  // Checksum validation (Luhn variant for DR cedulas)
  const weights = [1, 2, 1, 2, 1, 2, 1, 2, 1, 2];
  let sum = 0;

  for (let i = 0; i < 10; i++) {
    let product = parseInt(clean[i]) * weights[i];
    if (product >= 10) product = Math.floor(product / 10) + (product % 10);
    sum += product;
  }

  const checkDigit = (10 - (sum % 10)) % 10;
  const lastDigit = parseInt(clean[10]);

  if (checkDigit !== lastDigit) {
    return { valid: false, error: 'Digito verificador invalido' };
  }

  return { valid: true, formatted: `${clean.slice(0, 3)}-${clean.slice(3, 10)}-${clean.slice(10)}` };
};

const formatCedula = (cedula) => {
  const clean = cedula.replace(/[-\s]/g, '');
  if (clean.length !== 11) return cedula;
  return `${clean.slice(0, 3)}-${clean.slice(3, 10)}-${clean.slice(10)}`;
};

module.exports = { validateCedula, formatCedula };
