/**
 * CORS POR-LANDING para los endpoints publicos del landing externo.
 *
 * Cada landing define `allowed_origins` (lista de dominios). Este middleware valida el
 * header `Origin` contra esa lista EXACTA (nunca '*') y maneja el preflight OPTIONS.
 * Tambien carga la landing en `req.landing` para que el handler no la busque otra vez.
 *
 * Seguridad: es la barrera principal contra que cualquier sitio use el API publico de
 * /lookup (enumeracion del padron) o /register de una landing ajena.
 */
const { LandingPage } = require('../models');

function normalizeOrigins(val) {
  if (!val) return [];
  if (Array.isArray(val)) return val.map((s) => String(s).trim().replace(/\/+$/, '')).filter(Boolean);
  return String(val).split(',').map((s) => s.trim().replace(/\/+$/, '')).filter(Boolean);
}

async function landingCors(req, res, next) {
  const slug = req.params.slug;
  const origin = req.get('Origin');
  try {
    const landing = await LandingPage.findOne({ where: { slug, active: true } });
    if (!landing) return res.status(404).json({ error: 'Landing no encontrada o inactiva' });
    req.landing = landing;

    const allowed = normalizeOrigins(landing.allowed_origins);

    if (origin) {
      const cleanOrigin = origin.replace(/\/+$/, '');
      if (!allowed.includes(cleanOrigin)) {
        return res.status(403).json({ error: 'CORS: origen no permitido para esta landing' });
      }
      res.set('Access-Control-Allow-Origin', origin);
      res.set('Vary', 'Origin');
      res.set('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
      res.set('Access-Control-Allow-Headers', 'Content-Type');
      res.set('Access-Control-Max-Age', '600');
    }
    // Sin header Origin (same-origin o server-to-server): no es un cross-origin de navegador, se permite.

    if (req.method === 'OPTIONS') return res.status(204).end();
    return next();
  } catch (e) {
    console.error('[landingCors] error:', e.message);
    return res.status(500).json({ error: 'Error de CORS de landing' });
  }
}

module.exports = landingCors;
