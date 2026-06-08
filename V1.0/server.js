require('dotenv').config();

const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const path = require('path');

// Hardening (cargado opcionalmente: si no esta instalado, no rompe el server)
let helmet = null;
let rateLimit = null;
try { helmet = require('helmet'); } catch (_) { /* opcional */ }
try { rateLimit = require('express-rate-limit'); } catch (_) { /* opcional */ }

const db = require('./models');
const socketService = require('./services/socket');
const emailService = require('./services/email');
const smsService = require('./services/sms');
const scheduler = require('./services/scheduler');

// Route imports
const authRoutes = require('./routes/auth');
const citizenRoutes = require('./routes/citizens');
const surveyRoutes = require('./routes/surveys');
const reportRoutes = require('./routes/reports');
const institutionRoutes = require('./routes/institutions');
const partnerRoutes = require('./routes/partners');
const landingPageRoutes = require('./routes/landingPages');
const registrationReviewRoutes = require('./routes/registrationReview');
const analyticsRoutes = require('./routes/analytics');
const biometricRoutes = require('./routes/biometric');
const socialRoutes = require('./routes/social');
const chatbotRoutes = require('./routes/chatbot');
const mobilizationRoutes = require('./routes/mobilizations');
const adminRoutes = require('./routes/admin');
const notificationRoutes = require('./routes/notifications');
const dashboardRoutes = require('./routes/dashboard');
const uploadRoutes = require('./routes/upload');
const memberRoutes = require('./routes/members');
const padronRoutes = require('./routes/padron');
const configRoutes = require('./routes/config');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*', methods: ['GET', 'POST'] }
});

// ============================================================
// Middleware - Security hardening
// ============================================================
app.set('trust proxy', 1);

// --- Helmet (Security Headers) ---
// CSP se deja desactivada porque el SPA usa <script> inline y carga CDNs
// (Chart.js, Font Awesome, Leaflet). Todos los otros headers de helmet
// estan activos: HSTS, X-Frame-Options, X-Content-Type-Options,
// Referrer-Policy, Cross-Origin-Opener-Policy, Origin-Agent-Cluster, etc.
if (helmet) {
  app.use(helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,  // CDNs (FA, chart.js) se bloquearian si no
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    hsts: {
      maxAge: 63072000,                // 2 anos
      includeSubDomains: true,
      preload: true
    },
    frameguard: { action: 'deny' },
    noSniff: true,
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    xssFilter: true
  }));

  // Extra defense-in-depth: Permissions-Policy (restringe APIs sensibles del browser)
  app.use((req, res, next) => {
    res.setHeader(
      'Permissions-Policy',
      'accelerometer=(), camera=(self), geolocation=(self), gyroscope=(), magnetometer=(), microphone=(), payment=(), usb=()'
    );
    next();
  });
}

// --- CORS estricto ---
// En produccion, solo se aceptan los dominios conocidos. Railway, el dominio
// final, y opcionalmente uno extra via env var CORS_EXTRA_ORIGINS (csv).
const DEFAULT_ALLOWED_ORIGINS = [
  'https://algo-diferente-app-production-b8b5.up.railway.app',
  'https://algodiferente.do',
  'https://www.algodiferente.do',
  'http://localhost:3000',
  'http://localhost:5173',
  'capacitor://localhost',      // mobile Capacitor
  'ionic://localhost'           // mobile Ionic
];
const extraOrigins = (process.env.CORS_EXTRA_ORIGINS || '')
  .split(',')
  .map(s => s.trim())
  .filter(Boolean);
const ALLOWED_ORIGINS = [...DEFAULT_ALLOWED_ORIGINS, ...extraOrigins];

app.use(cors({
  origin: (origin, callback) => {
    // Permitir requests sin origin (curl, server-to-server, same-origin)
    if (!origin) return callback(null, true);
    if (ALLOWED_ORIGINS.includes(origin)) return callback(null, true);
    // Subdominios de railway.app permitidos (para previews/deploys)
    if (/\.up\.railway\.app$/.test(new URL(origin).hostname)) return callback(null, true);
    // No lanzamos Error aqui: hacerlo devolvia 500 y bloqueaba el CORS-por-landing del
    // landing externo ANTES de que corriera middleware/landingCors. Con callback(null,false)
    // la peticion pasa el gate global SIN cabecera ACAO; cada ruta publica de landing valida
    // su propio origen via landingCors (403 si no esta permitido). Los endpoints con auth
    // siguen protegidos por el Bearer token (no por CORS).
    console.warn('[cors] origin no global (se delega a landingCors si aplica):', origin);
    return callback(null, false);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Client-Platform', 'X-Client-App'],
  exposedHeaders: ['X-Total-Count', 'X-Page', 'X-Limit'],
  maxAge: 86400
}));

app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));
app.use(express.static(path.join(__dirname, 'public')));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Rate limiting estricto en endpoints publicos sensibles (registro de afiliados, auth)
// para frenar bots/scraping. Resto de endpoints siguen sin rate-limit explicito.
if (rateLimit) {
  const publicMembersLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 20,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'Demasiadas peticiones, espere un minuto' },
  });
  app.use('/api/members', publicMembersLimiter);

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 30,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'Demasiados intentos de autenticacion, espere 15 minutos' },
  });
  app.use('/api/auth/login', authLimiter);
}

// ============================================================
// API Routes
// ============================================================
app.use('/api/auth', authRoutes);
app.use('/api/citizens', citizenRoutes);
app.use('/api/surveys', surveyRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/institutions', institutionRoutes);
app.use('/api/partners', partnerRoutes);
app.use('/api/landing-pages', landingPageRoutes);
app.use('/api/registrations', registrationReviewRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/biometric', biometricRoutes);
app.use('/api/social', socialRoutes);
app.use('/api/chatbot', chatbotRoutes);
app.use('/api/mobilizations', mobilizationRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/upload', uploadRoutes);
app.use('/api/members', memberRoutes);
app.use('/api/padron', padronRoutes);
app.use('/api/config', configRoutes);

// ============================================================
// Public Landing Page Route (no auth) - sirve los 3 modos:
//   - template:      sirve el SPA, el cliente renderiza con welcome_text/colors
//   - custom_html:   sirve el HTML completo del campo custom_html
//   - external_url:  redirect 302 a la URL externa
// ============================================================
app.get('/landing/:slug', async (req, res) => {
  try {
    const landingPage = await db.LandingPage.findOne({
      where: { slug: req.params.slug, active: true }
    });
    if (!landingPage) {
      return res.status(404).sendFile(path.join(__dirname, 'public', 'index.html'));
    }
    // Incrementar contador de visitas (fire and forget)
    landingPage.increment('total_visits').catch(() => {});

    if (landingPage.landing_type === 'external_url' && landingPage.external_url) {
      return res.redirect(302, landingPage.external_url);
    }
    if (landingPage.landing_type === 'custom_html' && landingPage.custom_html) {
      res.set('Content-Type', 'text/html; charset=utf-8');
      // Inyectar un script al final del HTML que permita capturar registros via API
      const script =
        '\n<script>\n' +
        'window.ALGODIFERENTE_LANDING = ' + JSON.stringify({
          slug: landingPage.slug,
          partner_id: landingPage.partner_id,
          requires_email: landingPage.requires_email,
          phone_required: landingPage.phone_required,
          register_endpoint: '/api/landing-pages/' + landingPage.slug + '/register'
        }) + ';\n' +
        '</script>\n';
      const html = landingPage.custom_html.includes('</body>')
        ? landingPage.custom_html.replace('</body>', script + '</body>')
        : landingPage.custom_html + script;
      return res.send(html);
    }
    // Modo template: sirve el SPA, el cliente lee la landing por API y renderiza
    return res.sendFile(path.join(__dirname, 'public', 'index.html'));
  } catch (err) {
    console.error('Error sirviendo landing:', err);
    return res.status(500).send('Error interno');
  }
});

// SPA fallback
app.get('*', (req, res) => {
  if (!req.path.startsWith('/api/')) {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
  }
});

// ============================================================
// Error handler
// ============================================================
app.use((err, req, res, next) => {
  console.error('Error:', err.message);
  if (err.name === 'MulterError') {
    return res.status(400).json({ error: `Error de archivo: ${err.message}` });
  }
  res.status(err.status || 500).json({
    error: process.env.NODE_ENV === 'development' ? err.message : 'Error interno del servidor'
  });
});

// ============================================================
// Initialize Socket.IO
// ============================================================
socketService.init(io);

// ============================================================
// Start Server
// ============================================================
const PORT = process.env.PORT || 3000;

const bcrypt = require('bcryptjs');

const startServer = async () => {
  try {
    // Test database connection
    await db.sequelize.authenticate();
    console.log('MySQL connected successfully');

    // ============================================================
    // Defensive migrations - se ejecutan ANTES de sync() para garantizar
    // que las columnas nuevas existen aunque NODE_ENV !== 'development'.
    // Es idempotente: usa IF NOT EXISTS o cattch silenciosos.
    // ============================================================
    const safeAlter = async (sql, label) => {
      try {
        await db.sequelize.query(sql);
        console.log('[migration] OK:', label);
      } catch (e) {
        // Ignorar "Duplicate column" / "Duplicate key" / "check that column/key exists"
        if (/Duplicate (column|key)/i.test(e.message) || /already exists/i.test(e.message)) {
          // Ya aplicado, ok
        } else {
          console.warn('[migration] skip:', label, '-', e.message);
        }
      }
    };

    // Phase 2: origin tracking
    await safeAlter(
      "ALTER TABLE citizens ADD COLUMN registration_source VARCHAR(64) DEFAULT 'unknown'",
      'citizens.registration_source'
    );
    await safeAlter(
      "ALTER TABLE citizens ADD COLUMN source_landing_id CHAR(36) NULL",
      'citizens.source_landing_id'
    );
    await safeAlter(
      "ALTER TABLE citizens ADD COLUMN source_landing_slug VARCHAR(255) NULL",
      'citizens.source_landing_slug'
    );
    await safeAlter(
      "ALTER TABLE citizens ADD COLUMN source_partner_id CHAR(36) NULL",
      'citizens.source_partner_id'
    );
    // Phase 3: social media + biometrico
    await safeAlter(
      "ALTER TABLE citizens ADD COLUMN social_media JSON NULL",
      'citizens.social_media'
    );
    await safeAlter(
      "ALTER TABLE citizens ADD COLUMN biometric_status ENUM('NONE','PENDING','VERIFIED','REJECTED') DEFAULT 'NONE'",
      'citizens.biometric_status'
    );
    await safeAlter(
      "ALTER TABLE citizens ADD COLUMN biometric_verification_id CHAR(36) NULL",
      'citizens.biometric_verification_id'
    );
    // Completeness tracking (porcentaje + estado) en citizens
    await safeAlter(
      "ALTER TABLE citizens ADD COLUMN completeness_percent TINYINT UNSIGNED DEFAULT 0",
      'citizens.completeness_percent'
    );
    await safeAlter(
      "ALTER TABLE citizens ADD COLUMN completion_status ENUM('PENDING','COMPLETE') DEFAULT 'PENDING'",
      'citizens.completion_status'
    );
    await safeAlter(
      "CREATE INDEX idx_citizens_completion_status ON citizens (completion_status)",
      'idx citizens.completion_status'
    );
    await safeAlter(
      "CREATE INDEX idx_citizens_completeness_percent ON citizens (completeness_percent)",
      'idx citizens.completeness_percent'
    );

    // Phase 2: surveys publicas
    await safeAlter(
      "ALTER TABLE surveys ADD COLUMN slug VARCHAR(255) NULL UNIQUE",
      'surveys.slug'
    );
    await safeAlter(
      "ALTER TABLE surveys ADD COLUMN share_token VARCHAR(64) NULL UNIQUE",
      'surveys.share_token'
    );
    await safeAlter(
      "ALTER TABLE surveys ADD COLUMN public_enabled TINYINT(1) DEFAULT 0",
      'surveys.public_enabled'
    );
    await safeAlter(
      "ALTER TABLE surveys ADD COLUMN public_response_count INT DEFAULT 0",
      'surveys.public_response_count'
    );

    // Phase 2: landing_pages 3 modos
    await safeAlter(
      "ALTER TABLE landing_pages ADD COLUMN landing_type ENUM('template','custom_html','external_url') NOT NULL DEFAULT 'template'",
      'landing_pages.landing_type'
    );
    await safeAlter(
      "ALTER TABLE landing_pages ADD COLUMN custom_html LONGTEXT NULL",
      'landing_pages.custom_html'
    );
    await safeAlter(
      "ALTER TABLE landing_pages ADD COLUMN external_url VARCHAR(2048) NULL",
      'landing_pages.external_url'
    );

    // Landing externo: mapeo de campos + CORS por-landing
    await safeAlter(
      "ALTER TABLE landing_pages ADD COLUMN field_mapping JSON NULL",
      'landing_pages.field_mapping'
    );
    await safeAlter(
      "ALTER TABLE landing_pages ADD COLUMN allowed_origins JSON NULL",
      'landing_pages.allowed_origins'
    );
    // Verificacion de registro (no-padron por imagen + OCR)
    await safeAlter(
      "ALTER TABLE citizens ADD COLUMN verification_status ENUM('verificado_padron','pendiente_revision','aprobado','rechazado') NULL",
      'citizens.verification_status'
    );
    await safeAlter(
      "ALTER TABLE citizens ADD COLUMN cedula_front_url VARCHAR(500) NULL",
      'citizens.cedula_front_url'
    );
    await safeAlter(
      "ALTER TABLE citizens ADD COLUMN cedula_back_url VARCHAR(500) NULL",
      'citizens.cedula_back_url'
    );
    await safeAlter(
      "ALTER TABLE citizens ADD COLUMN ocr_data JSON NULL",
      'citizens.ocr_data'
    );
    await safeAlter(
      "ALTER TABLE citizens ADD COLUMN reviewed_by CHAR(36) NULL",
      'citizens.reviewed_by'
    );
    await safeAlter(
      "ALTER TABLE citizens ADD COLUMN reviewed_at DATETIME NULL",
      'citizens.reviewed_at'
    );
    await safeAlter(
      "CREATE INDEX idx_citizens_verification_status ON citizens (verification_status)",
      'idx citizens.verification_status'
    );

    // Indices (despues de las columnas)
    await safeAlter(
      "CREATE INDEX idx_citizens_registration_source ON citizens (registration_source)",
      'idx citizens.registration_source'
    );
    await safeAlter(
      "CREATE INDEX idx_citizens_source_partner_id ON citizens (source_partner_id)",
      'idx citizens.source_partner_id'
    );
    await safeAlter(
      "CREATE INDEX idx_citizens_source_landing_id ON citizens (source_landing_id)",
      'idx citizens.source_landing_id'
    );
    await safeAlter(
      "CREATE INDEX idx_surveys_public_enabled ON surveys (public_enabled)",
      'idx surveys.public_enabled'
    );
    await safeAlter(
      "CREATE INDEX idx_landing_pages_landing_type ON landing_pages (landing_type)",
      'idx landing_pages.landing_type'
    );

    // Sync all models (alter solo en dev; las migraciones defensivas
    // de arriba ya garantizan el schema critico para produccion)
    await db.sequelize.sync({ alter: process.env.NODE_ENV === 'development' });
    console.log('Database synced');

    // Seed default admin if no users exist
    const adminCount = await db.AdminUser.count();
    if (adminCount === 0) {
      const hashedPassword = await bcrypt.hash('admin123', 10);
      await db.AdminUser.create({
        full_name: 'Super Administrador',
        email: 'admin@sistema.com',
        password_hash: hashedPassword,
        role: 'SUPERADMIN',
        active: true
      });
      console.log('Default admin created: admin@sistema.com / admin123');
    }

    // Reset admin password via env var (one-shot recovery)
    // Setear ADMIN_RESET_EMAIL + ADMIN_RESET_PASSWORD en Railway, reiniciar una vez,
    // luego BORRAR las env vars.
    if (process.env.ADMIN_RESET_EMAIL && process.env.ADMIN_RESET_PASSWORD) {
      try {
        const email = process.env.ADMIN_RESET_EMAIL.trim().toLowerCase();
        const newHash = await bcrypt.hash(process.env.ADMIN_RESET_PASSWORD, 10);
        let admin = await db.AdminUser.findOne({ where: { email } });
        if (admin) {
          const updates = { password_hash: newHash, active: true };
          // Desbloquear si el modelo tiene campos de lockout
          if ('failed_login_attempts' in admin.dataValues) updates.failed_login_attempts = 0;
          if ('locked_until' in admin.dataValues) updates.locked_until = null;
          await admin.update(updates);
          console.log(`[admin-reset] Password reset OK para ${email} (cuenta desbloqueada)`);
        } else {
          await db.AdminUser.create({
            full_name: 'Super Administrador',
            email,
            password_hash: newHash,
            role: 'SUPERADMIN',
            active: true
          });
          console.log(`[admin-reset] Admin creado: ${email}`);
        }
        console.log('[admin-reset] IMPORTANTE: borra ADMIN_RESET_EMAIL y ADMIN_RESET_PASSWORD de Railway despues de este arranque.');
      } catch (e) {
        console.error('[admin-reset] error:', e.message);
      }
    }

    // Initialize scheduler
    scheduler.init(db, emailService, smsService);

    server.listen(PORT, () => {
      console.log(`\n========================================`);
      console.log(`  Registro Ciudadano RD - Server`);
      console.log(`  Port: ${PORT}`);
      console.log(`  URL: http://localhost:${PORT}`);
      console.log(`  API: http://localhost:${PORT}/api`);
      console.log(`  ENV: ${process.env.NODE_ENV}`);
      console.log(`========================================\n`);
    });
  } catch (error) {
    console.error('Failed to start server:', error.message);
    process.exit(1);
  }
};

startServer();
