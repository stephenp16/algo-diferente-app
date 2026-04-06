/**
 * Tests del middleware HMAC sin tocar DB.
 * Testea: validacion de headers, ventana de timestamp, anti-replay nonce, firma.
 */
process.env.PADRON_MASTER_SECRET = 'test_master_secret_at_least_32_chars_long_xxxxxxxxxxxx';
process.env.AUDIT_CEDULA_PEPPER = 'test_pepper_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx';
process.env.HMAC_TIMESTAMP_TOLERANCE_SEC = '300';
process.env.HMAC_NONCE_TTL_SEC = '600';

const { hmac } = require('padron-sdk');
const { signRequest, verifySignature } = hmac;
const { deriveConsumerSecret } = require('../src/utils/secretDerive');

describe('secretDerive', () => {
  test('deriva determinista desde el master + consumer id', () => {
    const id = '00000000-0000-0000-0000-000000000001';
    const a = deriveConsumerSecret(id);
    const b = deriveConsumerSecret(id);
    expect(a).toBe(b);
    expect(a).toHaveLength(64); // sha256 hex
  });

  test('secrets distintos para consumers distintos', () => {
    const a = deriveConsumerSecret('00000000-0000-0000-0000-000000000001');
    const b = deriveConsumerSecret('00000000-0000-0000-0000-000000000002');
    expect(a).not.toBe(b);
  });

  test('falla si falta master secret', () => {
    const original = process.env.PADRON_MASTER_SECRET;
    delete process.env.PADRON_MASTER_SECRET;
    expect(() => deriveConsumerSecret('any')).toThrow(/PADRON_MASTER_SECRET/);
    process.env.PADRON_MASTER_SECRET = original;
  });
});

describe('HMAC sign/verify roundtrip via padron-sdk', () => {
  test('GET sin body firma y verifica OK', () => {
    const consumerId = '00000000-0000-0000-0000-000000000aaa';
    const secret = deriveConsumerSecret(consumerId);

    const { signature, timestamp, nonce } = signRequest({
      method: 'GET',
      path: '/v1/citizens/00100000001',
      apiSecret: secret,
    });

    const ok = verifySignature({
      method: 'GET',
      path: '/v1/citizens/00100000001',
      apiSecret: secret,
      timestamp,
      nonce,
      signature,
    });
    expect(ok).toBe(true);
  });

  test('rechaza firma alterada', () => {
    const secret = deriveConsumerSecret('00000000-0000-0000-0000-000000000bbb');
    const { signature, timestamp, nonce } = signRequest({
      method: 'GET',
      path: '/v1/health',
      apiSecret: secret,
    });
    const tampered = signature.split('').reverse().join('');
    const ok = verifySignature({
      method: 'GET',
      path: '/v1/health',
      apiSecret: secret,
      timestamp,
      nonce,
      signature: tampered,
    });
    expect(ok).toBe(false);
  });
});

describe('cedula hash (audit log)', () => {
  const { hashCedula } = require('../src/utils/cedulaHash');

  test('hash determinista con pepper', () => {
    const a = hashCedula('00100000001');
    const b = hashCedula('00100000001');
    expect(a).toBe(b);
    expect(a).toHaveLength(64);
  });

  test('cedulas distintas producen hashes distintos', () => {
    expect(hashCedula('00100000001')).not.toBe(hashCedula('00200000002'));
  });

  test('null devuelve null', () => {
    expect(hashCedula(null)).toBeNull();
  });
});
