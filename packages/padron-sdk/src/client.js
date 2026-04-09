/**
 * PadronClient: cliente HTTP server-side para padron-api.
 *
 * Uso:
 *   const { PadronClient } = require('padron-sdk');
 *   const client = new PadronClient({
 *     baseUrl: process.env.PADRON_API_URL,
 *     apiKey: process.env.PADRON_API_KEY,
 *     apiSecret: process.env.PADRON_API_SECRET,
 *   });
 *   const citizen = await client.getCitizen('00100000001');
 *
 * IMPORTANTE: este cliente NO debe usarse en bundles cliente (browser/movil)
 * porque el apiSecret quedaria expuesto. Solo server-side.
 */

const axios = require('axios');
const { validateCedula, normalizeCedula } = require('./cedula');
const { signRequest } = require('./hmac');
const {
  InvalidCedulaError,
  AuthError,
  RateLimitError,
  NotFoundError,
  PadronApiError,
  NetworkError,
} = require('./errors');

const DEFAULT_TIMEOUT_MS = 5000;
const DEFAULT_RETRY_ATTEMPTS = 3;
const DEFAULT_RETRY_BASE_MS = 200;

class PadronClient {
  constructor(options = {}) {
    if (!options.baseUrl) throw new Error('PadronClient: baseUrl es requerido');
    if (!options.apiKey) throw new Error('PadronClient: apiKey es requerido');
    if (!options.apiSecret) throw new Error('PadronClient: apiSecret es requerido');

    this.baseUrl = options.baseUrl.replace(/\/+$/, '');
    this.apiKey = options.apiKey;
    this.apiSecret = options.apiSecret;
    this.timeout = options.timeout || DEFAULT_TIMEOUT_MS;
    this.retryAttempts = options.retryAttempts || DEFAULT_RETRY_ATTEMPTS;

    this.http = axios.create({
      baseURL: this.baseUrl,
      timeout: this.timeout,
      validateStatus: () => true, // delegamos manejo de errores
    });
  }

  // ---------- API publica ----------

  async getCitizen(dni) {
    const clean = this._validateAndNormalizeCedula(dni);
    return this._request('GET', `/v1/citizens/${clean}`);
  }

  async getCitizenNames(dni) {
    const clean = this._validateAndNormalizeCedula(dni);
    return this._request('GET', `/v1/citizens/${clean}/names`);
  }

  async citizenExists(dni) {
    const clean = this._validateAndNormalizeCedula(dni);
    const res = await this._request('GET', `/v1/citizens/${clean}/exists`);
    return Boolean(res && res.exists);
  }

  async listProvinces() {
    return this._request('GET', '/v1/provinces');
  }

  async getProvinceCounts() {
    return this._request('GET', '/v1/provinces/counts');
  }

  async listMunicipalitiesByProvince(provinceJceId) {
    if (!provinceJceId) throw new Error('provinceJceId requerido');
    return this._request('GET', `/v1/provinces/${provinceJceId}/municipalities`);
  }

  async listCollegesByMunicipality(municipalityJceId) {
    if (!municipalityJceId) throw new Error('municipalityJceId requerido');
    return this._request('GET', `/v1/municipalities/${municipalityJceId}/colleges`);
  }

  async getCollege(collegeJceId) {
    if (!collegeJceId) throw new Error('collegeJceId requerido');
    return this._request('GET', `/v1/colleges/${collegeJceId}`);
  }

  async health() {
    const res = await this.http.get('/v1/health');
    return res.data;
  }

  // ---------- internals ----------

  _validateAndNormalizeCedula(dni) {
    const result = validateCedula(dni);
    if (!result.valid) throw new InvalidCedulaError(result.error);
    return normalizeCedula(dni);
  }

  async _request(method, path, body) {
    let attempt = 0;
    let lastError;

    while (attempt < this.retryAttempts) {
      attempt++;
      try {
        const { signature, timestamp, nonce } = signRequest({
          method,
          path,
          body,
          apiSecret: this.apiSecret,
        });

        const res = await this.http.request({
          method,
          url: path,
          data: body,
          headers: {
            'X-API-Key': this.apiKey,
            'X-Timestamp': String(timestamp),
            'X-Nonce': nonce,
            'X-Signature': signature,
            'Content-Type': 'application/json',
            'User-Agent': 'padron-sdk/1.0.0',
          },
        });

        if (res.status >= 200 && res.status < 300) {
          return res.data;
        }

        const message = (res.data && (res.data.message || res.data.error)) || `HTTP ${res.status}`;

        if (res.status === 401 || res.status === 403) {
          throw new AuthError(message);
        }
        if (res.status === 404) {
          throw new NotFoundError(path);
        }
        if (res.status === 429) {
          const retryAfter = parseInt(res.headers['retry-after'], 10) || null;
          throw new RateLimitError(retryAfter);
        }
        if (res.status >= 500) {
          // 5xx -> reintentamos con backoff
          lastError = new PadronApiError(message, res.status);
          await this._backoff(attempt);
          continue;
        }
        // 4xx no retryable
        throw new PadronApiError(message, res.status);
      } catch (err) {
        // errores no-axios (validacion, retry-loop) o errores de red
        if (
          err instanceof InvalidCedulaError ||
          err instanceof AuthError ||
          err instanceof NotFoundError ||
          err instanceof RateLimitError ||
          (err instanceof PadronApiError && err.status < 500)
        ) {
          throw err;
        }
        // axios network error: ECONNREFUSED, ETIMEDOUT, etc.
        if (err.isAxiosError || err.code === 'ECONNREFUSED' || err.code === 'ETIMEDOUT') {
          lastError = new NetworkError(err);
          if (attempt < this.retryAttempts) {
            await this._backoff(attempt);
            continue;
          }
          throw lastError;
        }
        // PadronApiError 5xx en loop
        if (err instanceof PadronApiError) {
          lastError = err;
          if (attempt < this.retryAttempts) {
            await this._backoff(attempt);
            continue;
          }
          throw err;
        }
        throw err;
      }
    }

    throw lastError || new PadronApiError('Reintentos agotados');
  }

  _backoff(attempt) {
    const ms = DEFAULT_RETRY_BASE_MS * Math.pow(2, attempt - 1);
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}

module.exports = { PadronClient };
