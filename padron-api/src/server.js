/**
 * padron-api server.
 * Read-only API de consulta del padron electoral JCE.
 * Compartida entre Algo Diferente y otras APPs (microservicio).
 */
require('dotenv').config();

const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const compression = require('compression');
const morgan = require('morgan');

const logger = require('./utils/logger');
const { sequelize } = require('./models');
const hmacAuth = require('./middleware/hmacAuth');
const { consumerRateLimiter, ipRateLimiter } = require('./middleware/rateLimit');
const auditLog = require('./middleware/auditLog');

const citizensRoutes = require('./routes/citizens');
const provincesRoutes = require('./routes/provinces');
const municipalitiesRoutes = require('./routes/municipalities');
const collegesRoutes = require('./routes/colleges');

const app = express();
const PORT = parseInt(process.env.PORT, 10) || 4000;

// --- Body parser con captura de raw body para HMAC ---
app.use(
  express.json({
    limit: '64kb',
    verify: (req, _res, buf) => {
      req.rawBody = buf.toString('utf8');
    },
  })
);

// --- Seguridad base ---
app.set('trust proxy', 1);
app.use(helmet({ contentSecurityPolicy: false }));
app.use(compression());

// CORS estricto
const corsOrigins = (process.env.CORS_ALLOWED_ORIGINS || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);
app.use(
  cors({
    origin: corsOrigins.length > 0 ? corsOrigins : false,
    methods: ['GET'],
    allowedHeaders: ['Content-Type', 'X-API-Key', 'X-Timestamp', 'X-Nonce', 'X-Signature'],
    credentials: false,
  })
);

// Logging
app.use(morgan('combined', { stream: { write: (msg) => logger.info(msg.trim()) } }));

// --- Health (sin auth, con rate limit IP) ---
app.get('/v1/health', ipRateLimiter, async (req, res) => {
  try {
    await sequelize.authenticate();
    res.json({ status: 'ok', service: 'padron-api', timestamp: new Date().toISOString() });
  } catch (err) {
    res.status(503).json({ status: 'degraded', error: err.message });
  }
});

// --- Pipeline autenticada para todos los /v1/* ---
const authPipeline = [hmacAuth, consumerRateLimiter, auditLog];

app.use('/v1/citizens', authPipeline, citizensRoutes);
app.use('/v1/provinces', authPipeline, provincesRoutes);
app.use('/v1/municipalities', authPipeline, municipalitiesRoutes);
app.use('/v1/colleges', authPipeline, collegesRoutes);

// 404
app.use((req, res) => {
  res.status(404).json({ error: 'NOT_FOUND', message: `Ruta no encontrada: ${req.method} ${req.path}` });
});

// Error handler
app.use((err, req, res, _next) => {
  logger.error('Unhandled error', { err: err.message, stack: err.stack, path: req.path });
  res.status(500).json({ error: 'INTERNAL_ERROR', message: 'Error interno del servidor' });
});

// --- Start ---
async function start() {
  try {
    await sequelize.authenticate();
    logger.info('PostgreSQL conectado');

    // Crea TODAS las tablas si no existen (sync sin force, idempotente).
    // Las tablas del padron electoral (padron_citizens, etc) se crean vacias si
    // no existen. Si ya tienen datos del ETL, sync() no las toca. Si estan vacias,
    // los endpoints respondran arrays vacios en lugar de 500.
    const { ApiConsumer, QueryAuditLog, PadronProvince, PadronMunicipality, PadronCollege, PadronCitizen } = require('./models');
    await ApiConsumer.sync();
    await QueryAuditLog.sync();
    await PadronProvince.sync();
    await PadronMunicipality.sync();
    await PadronCollege.sync();
    await PadronCitizen.sync();
    logger.info('Todas las tablas sincronizadas (infraestructura + padron)');

    const provincesCount = await PadronProvince.count();
    const citizensCount = await PadronCitizen.count();
    if (provincesCount === 0 || citizensCount === 0) {
      logger.warn(`PADRON DATA VACIO: provincias=${provincesCount}, ciudadanos=${citizensCount}. Correr ETL para cargar dump.`);
    } else {
      logger.info(`Padron data: ${provincesCount} provincias, ${citizensCount} ciudadanos`);
    }

    // --- AUTOSEED ---
    // Si PADRON_AUTOSEED_ID esta definido y no existe un consumer con ese id,
    // crea uno automaticamente y loggea sus credenciales UNA VEZ (solo en primer
    // arranque). Evita tener que correr el script create-consumer.js via shell.
    // El ID fijo garantiza que el api_secret derivado es deterministico.
    const autoseedId = process.env.PADRON_AUTOSEED_ID;
    if (autoseedId) {
      try {
        const existing = await ApiConsumer.findOne({ where: { id: autoseedId } });
        if (!existing) {
          const crypto = require('crypto');
          const bcrypt = require('bcryptjs');
          const { deriveConsumerSecret } = require('./utils/secretDerive');

          const apiKey = 'pk_' + crypto.randomBytes(24).toString('hex');
          const apiKeyPrefix = apiKey.slice(0, 16);
          const apiKeyHash = await bcrypt.hash(apiKey, 10);
          const apiSecret = deriveConsumerSecret(autoseedId);
          const apiSecretHash = await bcrypt.hash(apiSecret, 10);

          await ApiConsumer.create({
            id: autoseedId,
            name: process.env.PADRON_AUTOSEED_NAME || 'algo-diferente-backend-autoseed',
            api_key_prefix: apiKeyPrefix,
            api_key_hash: apiKeyHash,
            api_secret_hash: apiSecretHash,
            rate_limit_per_min: parseInt(process.env.PADRON_AUTOSEED_RATE || '300', 10),
            contact_email: process.env.PADRON_AUTOSEED_EMAIL || null,
            notes: 'Auto-seeded via PADRON_AUTOSEED_ID env var on startup',
            is_active: true,
          });

          logger.warn('================================================================');
          logger.warn('AUTOSEED CONSUMER CREADO - guarda estas credenciales AHORA MISMO');
          logger.warn('================================================================');
          logger.warn(`CONSUMER_ID=${autoseedId}`);
          logger.warn(`PADRON_API_KEY=${apiKey}`);
          logger.warn(`PADRON_API_SECRET=${apiSecret}`);
          logger.warn('================================================================');
          logger.warn('Estas lineas solo se imprimen UNA VEZ. Copialas a las env vars del');
          logger.warn('backend consumer (PADRON_API_KEY + PADRON_API_SECRET) y reinicia.');
          logger.warn('================================================================');
        } else {
          logger.info(`Autoseed consumer ya existe: ${existing.name} (${autoseedId})`);
        }
      } catch (seedErr) {
        logger.error('Autoseed fallo', { err: seedErr.message });
      }
    }

    const consumerCount = await ApiConsumer.count();
    if (consumerCount === 0) {
      logger.warn('NO hay consumers registrados. Setea PADRON_AUTOSEED_ID=<uuid> en env vars y reinicia.');
    } else {
      logger.info(`api_consumers activos: ${consumerCount}`);
    }

    app.listen(PORT, () => {
      logger.info(`padron-api escuchando en :${PORT}`);
    });
  } catch (err) {
    logger.error('No se pudo iniciar padron-api', { err: err.message, stack: err.stack });
    process.exit(1);
  }
}

if (require.main === module) {
  start();
}

module.exports = app;
