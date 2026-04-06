const { validateCedula, formatCedula, normalizeCedula } = require('../src/cedula');

describe('validateCedula', () => {
  test('rechaza valores nulos/undefined', () => {
    expect(validateCedula(null).valid).toBe(false);
    expect(validateCedula(undefined).valid).toBe(false);
    expect(validateCedula('').valid).toBe(false);
  });

  test('rechaza longitudes incorrectas', () => {
    expect(validateCedula('12345').valid).toBe(false);
    expect(validateCedula('123456789012').valid).toBe(false);
  });

  test('rechaza caracteres no numericos', () => {
    expect(validateCedula('ABC1234567X').valid).toBe(false);
  });

  test('rechaza checksum invalido', () => {
    // 11 digitos pero checksum incorrecto
    expect(validateCedula('00100000000').valid).toBe(false);
    expect(validateCedula('12345678900').valid).toBe(false);
  });

  test('acepta cedulas con dashes', () => {
    // Construir una cedula valida deterministicamente:
    // tomamos los primeros 10 digitos y calculamos el checksum
    const base = '0010000000';
    const weights = [1, 2, 1, 2, 1, 2, 1, 2, 1, 2];
    let sum = 0;
    for (let i = 0; i < 10; i++) {
      let p = parseInt(base[i], 10) * weights[i];
      if (p >= 10) p = Math.floor(p / 10) + (p % 10);
      sum += p;
    }
    const check = (10 - (sum % 10)) % 10;
    const valid = base + check;
    const withDashes = `${valid.slice(0, 3)}-${valid.slice(3, 10)}-${valid.slice(10)}`;

    expect(validateCedula(valid).valid).toBe(true);
    expect(validateCedula(withDashes).valid).toBe(true);
    expect(validateCedula(valid).formatted).toBe(withDashes);
    expect(validateCedula(valid).raw).toBe(valid);
  });

  test('acepta cedula real con espacios', () => {
    const base = '0010000000';
    const weights = [1, 2, 1, 2, 1, 2, 1, 2, 1, 2];
    let sum = 0;
    for (let i = 0; i < 10; i++) {
      let p = parseInt(base[i], 10) * weights[i];
      if (p >= 10) p = Math.floor(p / 10) + (p % 10);
      sum += p;
    }
    const valid = base + ((10 - (sum % 10)) % 10);
    expect(validateCedula(`  ${valid}  `).valid).toBe(true);
  });
});

describe('formatCedula', () => {
  test('formatea 11 digitos correctamente', () => {
    expect(formatCedula('00100000001')).toBe('001-0000000-1');
  });

  test('devuelve input intacto si no son 11 digitos', () => {
    expect(formatCedula('123')).toBe('123');
  });
});

describe('normalizeCedula', () => {
  test('quita dashes y espacios', () => {
    expect(normalizeCedula('001-0000000-1')).toBe('00100000001');
    expect(normalizeCedula(' 001 0000000 1 ')).toBe('00100000001');
  });

  test('maneja null/undefined', () => {
    expect(normalizeCedula(null)).toBe('');
    expect(normalizeCedula(undefined)).toBe('');
  });
});
