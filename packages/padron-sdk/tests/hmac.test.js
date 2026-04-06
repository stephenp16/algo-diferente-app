const { signRequest, verifySignature, buildStringToSign, sha256Hex } = require('../src/hmac');

describe('hmac signing', () => {
  const secret = 'super-secret-key-for-testing';

  test('sha256Hex deterministico', () => {
    expect(sha256Hex('hola')).toBe(sha256Hex('hola'));
    expect(sha256Hex('hola')).not.toBe(sha256Hex('mundo'));
  });

  test('buildStringToSign incluye todos los componentes', () => {
    const s = buildStringToSign({
      method: 'get',
      path: '/v1/citizens/00100000001',
      timestamp: 1700000000,
      nonce: 'abc123',
      body: null,
    });
    expect(s.split('\n')).toHaveLength(5);
    expect(s).toContain('GET');
    expect(s).toContain('/v1/citizens/00100000001');
    expect(s).toContain('1700000000');
    expect(s).toContain('abc123');
  });

  test('signRequest produce signature determinista para inputs fijos', () => {
    const a = signRequest({
      method: 'GET',
      path: '/v1/health',
      apiSecret: secret,
      timestamp: 1700000000,
      nonce: 'fixed',
    });
    const b = signRequest({
      method: 'GET',
      path: '/v1/health',
      apiSecret: secret,
      timestamp: 1700000000,
      nonce: 'fixed',
    });
    expect(a.signature).toBe(b.signature);
  });

  test('verifySignature acepta firma valida', () => {
    const { signature, timestamp, nonce } = signRequest({
      method: 'POST',
      path: '/v1/citizens/00100000001',
      apiSecret: secret,
      body: { foo: 'bar' },
    });
    const ok = verifySignature({
      method: 'POST',
      path: '/v1/citizens/00100000001',
      body: { foo: 'bar' },
      apiSecret: secret,
      timestamp,
      nonce,
      signature,
    });
    expect(ok).toBe(true);
  });

  test('verifySignature rechaza body alterado', () => {
    const { signature, timestamp, nonce } = signRequest({
      method: 'POST',
      path: '/v1/x',
      apiSecret: secret,
      body: { foo: 'bar' },
    });
    const ok = verifySignature({
      method: 'POST',
      path: '/v1/x',
      body: { foo: 'TAMPERED' },
      apiSecret: secret,
      timestamp,
      nonce,
      signature,
    });
    expect(ok).toBe(false);
  });

  test('verifySignature rechaza secret incorrecto', () => {
    const { signature, timestamp, nonce } = signRequest({
      method: 'GET',
      path: '/v1/x',
      apiSecret: secret,
    });
    const ok = verifySignature({
      method: 'GET',
      path: '/v1/x',
      apiSecret: 'wrong-secret',
      timestamp,
      nonce,
      signature,
    });
    expect(ok).toBe(false);
  });
});
