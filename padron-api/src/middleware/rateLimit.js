/**
 * Rate limiting por consumer (per-minute).
 * Usa el rate_limit_per_min del consumer si esta autenticado, default si no.
 *
 * Store: in-memory (express-rate-limit default). Para cluster -> Redis store.
 */
const rateLimit = require('express-rate-limit');

const DEFAULT_LIMIT = parseInt(process.env.DEFAULT_RATE_LIMIT_PER_MIN, 10) || 120;

const consumerRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: (req) => (req.consumer && req.consumer.id) || req.ip,
  max: (req) => (req.consumer && req.consumer.rate_limit_per_min) || DEFAULT_LIMIT,
  message: { error: 'RATE_LIMIT', message: 'Demasiadas peticiones, espere un minuto' },
});

// Limit anti-bruteforce para endpoints sin auth (health, etc.)
const ipRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'RATE_LIMIT', message: 'Demasiadas peticiones desde esta IP' },
});

module.exports = { consumerRateLimiter, ipRateLimiter };
