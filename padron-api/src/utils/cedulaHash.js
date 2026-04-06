/**
 * Hashing de cedula para audit log (Ley 172-13).
 * Usa SHA-256 con pepper desde env var, no es reversible.
 */
const crypto = require('crypto');

function hashCedula(cedula) {
  if (!cedula) return null;
  const pepper = process.env.AUDIT_CEDULA_PEPPER || '';
  if (!pepper) {
    // En dev, fallar suave; en prod, esto deberia abortar el server start.
    return crypto.createHash('sha256').update(String(cedula)).digest('hex');
  }
  return crypto.createHash('sha256').update(`${pepper}:${cedula}`).digest('hex');
}

module.exports = { hashCedula };
