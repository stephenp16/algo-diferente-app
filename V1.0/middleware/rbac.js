const { Role, Permission, UserRole, RolePermission } = require('../models');

const checkRole = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'No autenticado' });
    }
    if (allowedRoles.includes(req.user.role)) {
      return next();
    }
    return res.status(403).json({ error: 'No tienes permisos para esta accion' });
  };
};

const checkPermission = (permissionName) => {
  return async (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'No autenticado' });
    }

    // Superadmin bypasses all permission checks
    if (req.user.role === 'SUPERADMIN') {
      return next();
    }

    try {
      const userRoles = await UserRole.findAll({
        where: { user_id: req.user.id },
        attributes: ['role_id']
      });

      if (userRoles.length === 0) {
        return res.status(403).json({ error: 'Sin roles asignados' });
      }

      const roleIds = userRoles.map(ur => ur.role_id);

      const rolePermissions = await RolePermission.findAll({
        where: { role_id: roleIds },
        include: [{
          model: Permission,
          where: { name: permissionName }
        }]
      });

      if (rolePermissions.length > 0) {
        return next();
      }

      return res.status(403).json({ error: 'Permiso denegado: ' + permissionName });
    } catch (err) {
      return res.status(500).json({ error: 'Error verificando permisos' });
    }
  };
};

module.exports = { checkRole, checkPermission };
