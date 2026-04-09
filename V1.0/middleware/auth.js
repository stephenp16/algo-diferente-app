const jwt = require('jsonwebtoken');
const { AdminUser } = require('../models');
const { rlsContext } = require('./rls');

const authenticate = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Token de acceso requerido' });
    }

    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    const user = await AdminUser.findByPk(decoded.id, {
      attributes: { exclude: ['password_hash', 'secret_2fa'] }
    });

    if (!user || !user.active) {
      return res.status(401).json({ error: 'Usuario no autorizado o inactivo' });
    }

    if (user.locked_until && new Date(user.locked_until) > new Date()) {
      return res.status(423).json({ error: 'Cuenta bloqueada temporalmente' });
    }

    req.user = user;
    // Setea req.rlsScope con el rol + filtros disponibles para este user
    rlsContext(req, res, () => {});
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Token expirado' });
    }
    if (err.name === 'JsonWebTokenError') {
      return res.status(401).json({ error: 'Token invalido' });
    }
    return res.status(500).json({ error: 'Error de autenticacion' });
  }
};

const optionalAuth = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.split(' ')[1];
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await AdminUser.findByPk(decoded.id, {
        attributes: { exclude: ['password_hash', 'secret_2fa'] }
      });
      if (user && user.active) {
        req.user = user;
      }
    }
  } catch (_) {
    // Token invalid or expired - continue without auth
  }
  next();
};

module.exports = { authenticate, optionalAuth };
