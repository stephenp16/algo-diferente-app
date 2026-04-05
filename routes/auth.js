const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { AdminUser, Role, UserRole } = require('../models');
const { authenticate } = require('../middleware/auth');
const { checkRole } = require('../middleware/rbac');

// POST /login
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email y contrasena son requeridos' });
    }

    const user = await AdminUser.findOne({ where: { email } });

    if (!user) {
      return res.status(401).json({ error: 'Credenciales invalidas' });
    }

    if (!user.active) {
      return res.status(403).json({ error: 'Cuenta desactivada. Contacte al administrador' });
    }

    // Check if account is locked
    if (user.locked_until && new Date(user.locked_until) > new Date()) {
      const minutesLeft = Math.ceil((new Date(user.locked_until) - new Date()) / 60000);
      return res.status(423).json({
        error: `Cuenta bloqueada temporalmente. Intente de nuevo en ${minutesLeft} minutos`
      });
    }

    const validPassword = await bcrypt.compare(password, user.password_hash);

    if (!validPassword) {
      // Increment failed attempts
      const attempts = (user.failed_login_attempts || 0) + 1;
      const updateData = { failed_login_attempts: attempts };

      // Lock after 5 failed attempts for 30 minutes
      if (attempts >= 5) {
        updateData.locked_until = new Date(Date.now() + 30 * 60 * 1000);
        updateData.failed_login_attempts = 0;
        await user.update(updateData);
        return res.status(423).json({
          error: 'Cuenta bloqueada por 30 minutos debido a multiples intentos fallidos'
        });
      }

      await user.update(updateData);
      return res.status(401).json({
        error: `Credenciales invalidas. Intentos restantes: ${5 - attempts}`
      });
    }

    // Reset failed attempts and update last login
    await user.update({
      failed_login_attempts: 0,
      locked_until: null,
      last_login_date: new Date()
    });

    const token = jwt.sign(
      { id: user.id, email: user.email, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRATION || '24h' }
    );

    const refreshToken = jwt.sign(
      { id: user.id, type: 'refresh' },
      process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    const userData = user.toJSON();
    delete userData.password_hash;
    delete userData.secret_2fa;

    res.json({
      message: 'Inicio de sesion exitoso',
      token,
      refreshToken,
      user: userData
    });
  } catch (err) {
    console.error('Error en login:', err);
    res.status(500).json({ error: 'Error interno del servidor' });
  }
});

// POST /register - Only SUPERADMIN can create users
router.post('/register', authenticate, checkRole('SUPERADMIN'), async (req, res) => {
  try {
    const { full_name, email, password, role, partner_id, institution_id } = req.body;

    if (!full_name || !email || !password || !role) {
      return res.status(400).json({ error: 'Nombre, email, contrasena y rol son requeridos' });
    }

    const existing = await AdminUser.findOne({ where: { email } });
    if (existing) {
      return res.status(409).json({ error: 'Ya existe un usuario con ese email' });
    }

    const password_hash = await bcrypt.hash(password, 10);

    const user = await AdminUser.create({
      full_name,
      email,
      password_hash,
      role,
      partner_id: partner_id || null,
      institution_id: institution_id || null
    });

    const userData = user.toJSON();
    delete userData.password_hash;
    delete userData.secret_2fa;

    res.status(201).json({
      message: 'Usuario creado exitosamente',
      user: userData
    });
  } catch (err) {
    console.error('Error en registro:', err);
    res.status(500).json({ error: 'Error al crear usuario' });
  }
});

// POST /refresh - Refresh JWT token
router.post('/refresh', async (req, res) => {
  try {
    const { refreshToken } = req.body;

    if (!refreshToken) {
      return res.status(400).json({ error: 'Refresh token es requerido' });
    }

    const decoded = jwt.verify(
      refreshToken,
      process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET
    );

    if (decoded.type !== 'refresh') {
      return res.status(401).json({ error: 'Token invalido' });
    }

    const user = await AdminUser.findByPk(decoded.id);

    if (!user || !user.active) {
      return res.status(401).json({ error: 'Usuario no encontrado o inactivo' });
    }

    const token = jwt.sign(
      { id: user.id, email: user.email, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRATION || '24h' }
    );

    const newRefreshToken = jwt.sign(
      { id: user.id, type: 'refresh' },
      process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.json({
      message: 'Token renovado exitosamente',
      token,
      refreshToken: newRefreshToken
    });
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Refresh token expirado. Inicie sesion nuevamente' });
    }
    console.error('Error al renovar token:', err);
    res.status(500).json({ error: 'Error al renovar token' });
  }
});

// GET /me - Get current user info
router.get('/me', authenticate, async (req, res) => {
  try {
    const user = await AdminUser.findByPk(req.user.id, {
      attributes: { exclude: ['password_hash', 'secret_2fa'] },
      include: [{
        model: Role,
        through: { model: UserRole, attributes: [] }
      }]
    });

    if (!user) {
      return res.status(404).json({ error: 'Usuario no encontrado' });
    }

    res.json({ user });
  } catch (err) {
    console.error('Error al obtener perfil:', err);
    res.status(500).json({ error: 'Error al obtener informacion del usuario' });
  }
});

// PUT /change-password
router.put('/change-password', authenticate, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({ error: 'Contrasena actual y nueva contrasena son requeridas' });
    }

    if (newPassword.length < 8) {
      return res.status(400).json({ error: 'La nueva contrasena debe tener al menos 8 caracteres' });
    }

    const user = await AdminUser.findByPk(req.user.id);

    const validPassword = await bcrypt.compare(currentPassword, user.password_hash);
    if (!validPassword) {
      return res.status(401).json({ error: 'Contrasena actual incorrecta' });
    }

    const password_hash = await bcrypt.hash(newPassword, 10);
    await user.update({ password_hash });

    res.json({ message: 'Contrasena actualizada exitosamente' });
  } catch (err) {
    console.error('Error al cambiar contrasena:', err);
    res.status(500).json({ error: 'Error al cambiar contrasena' });
  }
});

// POST /forgot-password
router.post('/forgot-password', async (req, res) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({ error: 'Email es requerido' });
    }

    // Placeholder - always return success for security (don't reveal if email exists)
    res.json({
      message: 'Si el email esta registrado, recibira instrucciones para restablecer su contrasena'
    });
  } catch (err) {
    console.error('Error en forgot-password:', err);
    res.status(500).json({ error: 'Error al procesar solicitud' });
  }
});

module.exports = router;
