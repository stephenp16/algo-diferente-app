/**
 * Row-Level Security (app-level).
 *
 * MySQL no tiene RLS nativo como Postgres, asi que implementamos el filtrado
 * a nivel de aplicacion. Este middleware calcula `req.rlsScope` segun el rol
 * del usuario autenticado:
 *
 *   SUPERADMIN  -> ve todo
 *   ADMIN       -> ve todo (acceso amplio pero auditado)
 *   PARTNER     -> solo ve citizens/reports/surveys asociados a su partner_id
 *   INSTITUTION -> solo ve reports cuyo destination_institution_id coincide
 *
 * Los endpoints que usen RLS deben llamar `applyRlsToWhere(req, 'Citizen', where)`
 * antes de construir la query. Si no se llama, el comportamiento default es
 * "acceso completo" (para mantener compatibilidad con endpoints ya escritos).
 *
 * Este middleware debe montarse DESPUES de `authenticate`.
 */

function rlsContext(req, res, next) {
  if (!req.user) {
    req.rlsScope = { role: null, partnerId: null, institutionId: null, canReadAll: false };
    return next();
  }

  const role = req.user.role;
  const canReadAll = role === 'SUPERADMIN' || role === 'ADMIN';

  req.rlsScope = {
    role,
    userId: req.user.id,
    partnerId: req.user.partner_id || null,
    institutionId: req.user.institution_id || null,
    canReadAll
  };
  next();
}

/**
 * Muta (y devuelve) `where` agregando filtros RLS para un modelo especifico.
 *
 * @param {object} req - Express request con req.rlsScope ya seteado
 * @param {string} modelName - 'Citizen' | 'Report' | 'Survey' | 'Mobilization' | etc
 * @param {object} where - objeto where de Sequelize
 * @returns {object} where mutado
 */
function applyRlsToWhere(req, modelName, where = {}) {
  const scope = req.rlsScope || {};

  // Acceso amplio: sin restricciones adicionales
  if (scope.canReadAll) return where;

  switch (modelName) {
    case 'Citizen':
      if (scope.role === 'PARTNER' && scope.partnerId) {
        where.source_partner_id = scope.partnerId;
      }
      break;
    case 'Report':
      if (scope.role === 'INSTITUTION' && scope.institutionId) {
        where.destination_institution_id = scope.institutionId;
      } else if (scope.role === 'PARTNER' && scope.partnerId) {
        // Partner solo ve reportes de ciudadanos de su partner
        // (requiere join con citizens - el endpoint se encarga)
        where._rlsPartnerId = scope.partnerId;
      }
      break;
    case 'Survey':
    case 'LandingPage':
      if (scope.role === 'PARTNER' && scope.partnerId) {
        where.partner_id = scope.partnerId;
      }
      break;
    case 'Mobilization':
      if (scope.role === 'PARTNER' && scope.partnerId) {
        where.partner_id = scope.partnerId;
      }
      break;
  }

  return where;
}

/**
 * Guard que requiere un rol minimo. Bloquea con 403 si el usuario no califica.
 * Uso: router.post('/admin-only', requireRole('SUPERADMIN'), handler)
 */
function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'No autenticado' });
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        error: 'Permisos insuficientes',
        required_roles: allowedRoles,
        your_role: req.user.role
      });
    }
    next();
  };
}

module.exports = {
  rlsContext,
  applyRlsToWhere,
  requireRole
};
