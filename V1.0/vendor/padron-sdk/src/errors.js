/**
 * Errores tipados del SDK. Permiten al consumidor hacer manejo granular.
 */

class PadronSdkError extends Error {
  constructor(message, code, cause) {
    super(message);
    this.name = this.constructor.name;
    this.code = code || 'PADRON_SDK_ERROR';
    if (cause) this.cause = cause;
  }
}

class InvalidCedulaError extends PadronSdkError {
  constructor(message) {
    super(message || 'Cedula invalida', 'INVALID_CEDULA');
  }
}

class AuthError extends PadronSdkError {
  constructor(message, cause) {
    super(message || 'Autenticacion fallida con padron-api', 'AUTH_ERROR', cause);
  }
}

class RateLimitError extends PadronSdkError {
  constructor(retryAfterSeconds, cause) {
    super('Rate limit alcanzado en padron-api', 'RATE_LIMIT', cause);
    this.retryAfterSeconds = retryAfterSeconds || null;
  }
}

class NotFoundError extends PadronSdkError {
  constructor(resource, cause) {
    super(`No encontrado: ${resource}`, 'NOT_FOUND', cause);
    this.resource = resource;
  }
}

class PadronApiError extends PadronSdkError {
  constructor(message, status, cause) {
    super(message || 'Error de padron-api', 'API_ERROR', cause);
    this.status = status;
  }
}

class NetworkError extends PadronSdkError {
  constructor(cause) {
    super('Error de red contactando padron-api', 'NETWORK_ERROR', cause);
  }
}

module.exports = {
  PadronSdkError,
  InvalidCedulaError,
  AuthError,
  RateLimitError,
  NotFoundError,
  PadronApiError,
  NetworkError,
};
