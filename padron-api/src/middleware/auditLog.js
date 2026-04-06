/**
 * Middleware de auditoria. Registra TODA consulta exitosa o fallida en query_audit_log.
 * Cumple Ley 172-13: la cedula consultada se almacena hasheada con SHA-256 + pepper.
 */
const { QueryAuditLog } = require('../models');
const { hashCedula } = require('../utils/cedulaHash');
const logger = require('../utils/logger');

function extractCedulaFromPath(path) {
  // /v1/citizens/00100000001 o /v1/citizens/00100000001/names o /v1/citizens/00100000001/exists
  const m = path.match(/\/v1\/citizens\/(\d{11})/);
  return m ? m[1] : null;
}

function auditLogMiddleware(req, res, next) {
  const start = Date.now();

  // Capturar cuando termine
  res.on('finish', () => {
    setImmediate(async () => {
      try {
        const cedula = extractCedulaFromPath(req.originalUrl);
        await QueryAuditLog.create({
          consumer_id: (req.consumer && req.consumer.id) || null,
          consumer_name: (req.consumer && req.consumer.name) || null,
          method: req.method,
          endpoint: req.originalUrl.split('?')[0],
          cedula_hash: cedula ? hashCedula(cedula) : null,
          ip: req.ip,
          user_agent: (req.headers['user-agent'] || '').slice(0, 500),
          response_status: res.statusCode,
          response_time_ms: Date.now() - start,
          error_code: res.statusCode >= 400 ? res.locals.errorCode || null : null,
        });
      } catch (err) {
        logger.warn('AuditLog falla (no-bloqueante)', { err: err.message });
      }
    });
  });

  next();
}

module.exports = auditLogMiddleware;
