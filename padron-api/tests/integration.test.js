/**
 * Test de integracion del padron-api levantando el server con SQLite en memoria
 * (no requiere Postgres). Verifica:
 *   - GET /v1/health sin auth
 *   - GET /v1/citizens/:dni con HMAC valido devuelve la cedula sembrada
 *   - GET /v1/citizens/:dni sin HMAC -> 401
 *   - GET /v1/citizens/:dni con timestamp viejo -> 401
 *   - GET /v1/citizens/:dni con nonce repetido -> 401
 *   - GET /v1/citizens/:dni con cedula invalida -> 422
 *   - GET /v1/citizens/:dni con cedula valida pero no en padron -> 404
 */
process.env.PADRON_MASTER_SECRET = 'test_master_secret_at_least_32_chars_long_xxxxxxxx';
process.env.AUDIT_CEDULA_PEPPER = 'test_pepper_xxxxxxxxxxxxxxxxxxxxxxxxx';
process.env.HMAC_TIMESTAMP_TOLERANCE_SEC = '300';
process.env.HMAC_NONCE_TTL_SEC = '600';
process.env.NODE_ENV = 'test';
process.env.LOG_LEVEL = 'error';

// Forzar SQLite in-memory antes de cargar models
jest.mock('../src/config/database', () => {
  const { Sequelize } = require('sequelize');
  return new Sequelize('sqlite::memory:', { logging: false });
});

const request = require('supertest');
const bcrypt = require('bcryptjs');

const sequelize = require('../src/config/database');
const models = require('../src/models');
const { deriveConsumerSecret } = require('../src/utils/secretDerive');
const { hmac } = require('padron-sdk');

let app;
let consumer;
let apiKey;
let apiSecret;

// Construir cedula valida
function buildValidCedula(prefix = '0010000000') {
  const weights = [1, 2, 1, 2, 1, 2, 1, 2, 1, 2];
  let sum = 0;
  for (let i = 0; i < 10; i++) {
    let p = parseInt(prefix[i], 10) * weights[i];
    if (p >= 10) p = Math.floor(p / 10) + (p % 10);
    sum += p;
  }
  return prefix + ((10 - (sum % 10)) % 10);
}

const VALID_CEDULA = buildValidCedula('0010000000');

beforeAll(async () => {
  await sequelize.sync({ force: true });

  // Sembrar provincias / municipios / colegios / 1 ciudadano
  await models.PadronProvince.create({
    jce_id: 1,
    name: 'Distrito Nacional',
    imported_at: new Date(),
  });
  await models.PadronMunicipality.create({
    jce_id: 10,
    name: 'Santo Domingo',
    province_jce_id: 1,
    is_municipal_district: false,
    imported_at: new Date(),
  });
  await models.PadronCollege.create({
    jce_id: 100,
    jce_code: 'C-001',
    jce_description: 'Escuela Primaria',
    province_jce_id: 1,
    municipality_jce_id: 10,
    voters_count: 250,
    imported_at: new Date(),
  });
  await models.PadronCitizen.create({
    dni: VALID_CEDULA,
    names: 'Juan',
    surname1: 'Perez',
    surname2: 'Gomez',
    sex_type: 'male',
    birth_date: '1990-01-15',
    province_jce_id: 1,
    municipality_jce_id: 10,
    college_jce_id: 100,
    imported_at: new Date(),
  });

  // Crear consumer de prueba
  apiKey = 'pk_test_' + 'a'.repeat(40);
  consumer = await models.ApiConsumer.create({
    name: 'test-consumer',
    api_key_prefix: apiKey.slice(0, 16),
    api_key_hash: await bcrypt.hash(apiKey, 4),
    api_secret_hash: 'placeholder',
    rate_limit_per_min: 10000,
    is_active: true,
  });
  apiSecret = deriveConsumerSecret(consumer.id);
  await consumer.update({ api_secret_hash: await bcrypt.hash(apiSecret, 4) });

  // Limpiar cache de consumers en hmacAuth (previo a require del server)
  // El cache es a nivel modulo, asi que requerimos el server DESPUES del seed
  app = require('../src/server');
});

afterAll(async () => {
  await sequelize.close();
});

function signedHeaders(method, path, body) {
  const { signature, timestamp, nonce } = hmac.signRequest({ method, path, body, apiSecret });
  return {
    'X-API-Key': apiKey,
    'X-Timestamp': String(timestamp),
    'X-Nonce': nonce,
    'X-Signature': signature,
  };
}

describe('padron-api integration', () => {
  test('GET /v1/health (sin auth) responde ok', async () => {
    const res = await request(app).get('/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });

  test('GET /v1/citizens/:dni con HMAC valido devuelve ciudadano', async () => {
    const path = `/v1/citizens/${VALID_CEDULA}`;
    const res = await request(app).get(path).set(signedHeaders('GET', path));
    expect(res.status).toBe(200);
    expect(res.body.dni).toBe(VALID_CEDULA);
    expect(res.body.first_name).toBe('Juan');
    expect(res.body.last_name).toBe('Perez Gomez');
    expect(res.body.province.name).toBe('Distrito Nacional');
    expect(res.body.municipality.name).toBe('Santo Domingo');
    expect(res.body.college.code).toBe('C-001');
  });

  test('GET /v1/citizens/:dni sin headers HMAC -> 401', async () => {
    const res = await request(app).get(`/v1/citizens/${VALID_CEDULA}`);
    expect(res.status).toBe(401);
    expect(res.body.error).toBe('AUTH_MISSING_HEADERS');
  });

  test('GET /v1/citizens/:dni con timestamp fuera de ventana -> 401', async () => {
    const path = `/v1/citizens/${VALID_CEDULA}`;
    const headers = signedHeaders('GET', path);
    const oldTimestamp = String(Math.floor(Date.now() / 1000) - 3600);
    const { signature } = hmac.signRequest({
      method: 'GET',
      path,
      apiSecret,
      timestamp: oldTimestamp,
      nonce: headers['X-Nonce'],
    });
    const res = await request(app).get(path).set({
      'X-API-Key': apiKey,
      'X-Timestamp': oldTimestamp,
      'X-Nonce': headers['X-Nonce'] + 'Z',
      'X-Signature': signature,
    });
    expect(res.status).toBe(401);
    expect(res.body.error).toBe('AUTH_TIMESTAMP_OUT_OF_WINDOW');
  });

  test('GET /v1/citizens/:dni con nonce repetido -> 401', async () => {
    const path = `/v1/citizens/${VALID_CEDULA}`;
    const fixedNonce = 'fixed-nonce-12345';
    const ts = Math.floor(Date.now() / 1000);
    const { signature } = hmac.signRequest({ method: 'GET', path, apiSecret, timestamp: ts, nonce: fixedNonce });
    const headers = {
      'X-API-Key': apiKey,
      'X-Timestamp': String(ts),
      'X-Nonce': fixedNonce,
      'X-Signature': signature,
    };
    const first = await request(app).get(path).set(headers);
    expect(first.status).toBe(200);
    const second = await request(app).get(path).set(headers);
    expect(second.status).toBe(401);
    expect(second.body.error).toBe('AUTH_NONCE_REPLAY');
  });

  test('GET /v1/citizens/:dni con cedula invalida -> 422', async () => {
    const path = '/v1/citizens/12345';
    const res = await request(app).get(path).set(signedHeaders('GET', path));
    expect(res.status).toBe(422);
    expect(res.body.error).toBe('INVALID_CEDULA');
  });

  test('GET /v1/citizens/:dni con cedula valida pero no en padron -> 404', async () => {
    // Otra cedula valida diferente a la sembrada
    const otherCedula = buildValidCedula('0020000000');
    const path = `/v1/citizens/${otherCedula}`;
    const res = await request(app).get(path).set(signedHeaders('GET', path));
    expect(res.status).toBe(404);
    expect(res.body.error).toBe('CITIZEN_NOT_FOUND');
  });

  test('GET /v1/citizens/:dni/names devuelve solo nombres', async () => {
    const path = `/v1/citizens/${VALID_CEDULA}/names`;
    const res = await request(app).get(path).set(signedHeaders('GET', path));
    expect(res.status).toBe(200);
    expect(res.body.first_name).toBe('Juan');
    expect(res.body.last_name).toBe('Perez Gomez');
    expect(res.body.dni).toBe(VALID_CEDULA);
    expect(res.body.province).toBeUndefined();
  });

  test('GET /v1/citizens/:dni/exists devuelve true para sembrada', async () => {
    const path = `/v1/citizens/${VALID_CEDULA}/exists`;
    const res = await request(app).get(path).set(signedHeaders('GET', path));
    expect(res.status).toBe(200);
    expect(res.body.exists).toBe(true);
  });

  test('GET /v1/provinces lista provincias', async () => {
    const path = '/v1/provinces';
    const res = await request(app).get(path).set(signedHeaders('GET', path));
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBe(1);
    expect(res.body.data[0].name).toBe('Distrito Nacional');
  });

  test('GET /v1/provinces/:id/municipalities devuelve municipios', async () => {
    const path = '/v1/provinces/1/municipalities';
    const res = await request(app).get(path).set(signedHeaders('GET', path));
    expect(res.status).toBe(200);
    expect(res.body.data[0].name).toBe('Santo Domingo');
  });

  test('GET /v1/municipalities/:id/colleges devuelve colegios', async () => {
    const path = '/v1/municipalities/10/colleges';
    const res = await request(app).get(path).set(signedHeaders('GET', path));
    expect(res.status).toBe(200);
    expect(res.body.data[0].jce_code).toBe('C-001');
  });
});
