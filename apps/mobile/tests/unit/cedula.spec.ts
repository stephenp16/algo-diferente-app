/**
 * Test del wrapper local de cedula que reexporta padron-sdk/cedula.
 * Garantiza que la app movil usa la MISMA validacion Luhn que el backend y el padron-api.
 */
import { describe, it, expect } from 'vitest';
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore - subpath sin tipos
import { validateCedula, normalizeCedula } from 'padron-sdk/cedula';

describe('cedula (padron-sdk subpath)', () => {
  it('rechaza cedula vacia', () => {
    expect(validateCedula('').valid).toBe(false);
  });

  it('rechaza cedulas con menos de 11 digitos', () => {
    expect(validateCedula('123').valid).toBe(false);
  });

  it('rechaza cedula con checksum invalido', () => {
    expect(validateCedula('00100000000').valid).toBe(false);
  });

  it('acepta cedula valida (calculada con Luhn)', () => {
    // Construir una cedula valida deterministicamente
    const base = '0010000000';
    const weights = [1, 2, 1, 2, 1, 2, 1, 2, 1, 2];
    let sum = 0;
    for (let i = 0; i < 10; i++) {
      let p = parseInt(base[i], 10) * weights[i];
      if (p >= 10) p = Math.floor(p / 10) + (p % 10);
      sum += p;
    }
    const valid = base + ((10 - (sum % 10)) % 10);
    expect(validateCedula(valid).valid).toBe(true);
    expect(normalizeCedula(`${valid.slice(0, 3)}-${valid.slice(3, 10)}-${valid.slice(10)}`)).toBe(valid);
  });
});
