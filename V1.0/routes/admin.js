const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const { Op } = require('sequelize');
const {
  AdminUser, Role, Permission, RolePermission, UserRole,
  Department, AuditLog, SystemConfig, sequelize
} = require('../models');
const { authenticate } = require('../middleware/auth');
const { checkRole } = require('../middleware/rbac');
const { paginate, buildPaginationMeta } = require('../utils/helpers');
const { DEFAULT_PERMISSIONS, ROLES } = require('../utils/constants');

// All routes require authentication + SUPERADMIN or ADMIN role
router.use(authenticate);
router.use(checkRole('SUPERADMIN', 'ADMIN'));

// ============================================================
// USERS
// ============================================================

// GET /users - List admin users with pagination
router.get('/users', async (req, res) => {
  try {
    const { page = 1, limit = 20, role, active, search } = req.query;

    const where = {};
    if (role) where.role = role;
    if (active !== undefined) where.active = active === 'true';
    if (search) {
      where[Op.or] = [
        { full_name: { [Op.like]: `%${search}%` } },
        { email: { [Op.like]: `%${search}%` } }
      ];
    }

    const query = paginate({
      where,
      attributes: { exclude: ['password_hash', 'secret_2fa'] },
      include: [{
        model: Role,
        through: { attributes: [] }
      }],
      order: [['created_at', 'DESC']]
    }, { page, limit });

    const { count, rows } = await AdminUser.findAndCountAll(query);

    res.json({
      message: 'Usuarios obtenidos exitosamente',
      data: rows,
      pagination: buildPaginationMeta(count, page, limit)
    });
  } catch (err) {
    console.error('Error al listar usuarios:', err);
    res.status(500).json({ error: 'Error al obtener lista de usuarios' });
  }
});

// GET /users/:id - Get admin user with roles
router.get('/users/:id', async (req, res) => {
  try {
    const user = await AdminUser.findByPk(req.params.id, {
      attributes: { exclude: ['password_hash', 'secret_2fa'] },
      include: [{
        model: Role,
        through: { attributes: [] },
        include: [{
          model: Permission,
          through: { attributes: [] }
        }]
      }]
    });

    if (!user) {
      return res.status(404).json({ error: 'Usuario no encontrado' });
    }

    res.json({
      message: 'Usuario obtenido exitosamente',
      data: user
    });
  } catch (err) {
    console.error('Error al obtener usuario:', err);
    res.status(500).json({ error: 'Error al obtener usuario' });
  }
});

// POST /users - Create admin user (SUPERADMIN only)
router.post('/users', checkRole('SUPERADMIN'), async (req, res) => {
  try {
    const { full_name, email, password, role, partner_id, institution_id } = req.body;

    if (!full_name || !email || !password) {
      return res.status(400).json({ error: 'Nombre, email y contrasena son requeridos' });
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
      role: role || ROLES.ADMIN,
      partner_id: partner_id || null,
      institution_id: institution_id || null
    });

    const userData = user.toJSON();
    delete userData.password_hash;
    delete userData.secret_2fa;

    res.status(201).json({
      message: 'Usuario creado exitosamente',
      data: userData
    });
  } catch (err) {
    console.error('Error al crear usuario:', err);
    res.status(500).json({ error: 'Error al crear usuario' });
  }
});

// PUT /users/:id - Update admin user
router.put('/users/:id', async (req, res) => {
  try {
    const user = await AdminUser.findByPk(req.params.id);

    if (!user) {
      return res.status(404).json({ error: 'Usuario no encontrado' });
    }

    const updateData = { ...req.body };
    delete updateData.password_hash;
    delete updateData.id;

    // If password is provided, hash it
    if (updateData.password) {
      updateData.password_hash = await bcrypt.hash(updateData.password, 10);
      delete updateData.password;
    }

    // Check email uniqueness if changing
    if (updateData.email && updateData.email !== user.email) {
      const existing = await AdminUser.findOne({
        where: { email: updateData.email, id: { [Op.ne]: req.params.id } }
      });
      if (existing) {
        return res.status(409).json({ error: 'Ya existe un usuario con ese email' });
      }
    }

    await user.update(updateData);

    const userData = user.toJSON();
    delete userData.password_hash;
    delete userData.secret_2fa;

    res.json({
      message: 'Usuario actualizado exitosamente',
      data: userData
    });
  } catch (err) {
    console.error('Error al actualizar usuario:', err);
    res.status(500).json({ error: 'Error al actualizar usuario' });
  }
});

// DELETE /users/:id - Soft delete (active=false)
router.delete('/users/:id', async (req, res) => {
  try {
    const user = await AdminUser.findByPk(req.params.id);

    if (!user) {
      return res.status(404).json({ error: 'Usuario no encontrado' });
    }

    await user.update({ active: false });

    res.json({ message: 'Usuario desactivado exitosamente' });
  } catch (err) {
    console.error('Error al desactivar usuario:', err);
    res.status(500).json({ error: 'Error al desactivar usuario' });
  }
});

// POST /users/:id/roles - Assign roles to user
router.post('/users/:id/roles', async (req, res) => {
  try {
    const { role_ids } = req.body;

    if (!Array.isArray(role_ids) || role_ids.length === 0) {
      return res.status(400).json({ error: 'Se requiere un arreglo de role_ids' });
    }

    const user = await AdminUser.findByPk(req.params.id);
    if (!user) {
      return res.status(404).json({ error: 'Usuario no encontrado' });
    }

    // Verify all roles exist
    const roles = await Role.findAll({ where: { id: role_ids } });
    if (roles.length !== role_ids.length) {
      return res.status(400).json({ error: 'Uno o mas roles no existen' });
    }

    // Remove existing roles and assign new ones
    await UserRole.destroy({ where: { user_id: req.params.id } });
    const userRoles = role_ids.map(role_id => ({
      user_id: req.params.id,
      role_id
    }));
    await UserRole.bulkCreate(userRoles);

    res.json({
      message: 'Roles asignados exitosamente',
      data: { user_id: req.params.id, role_ids }
    });
  } catch (err) {
    console.error('Error al asignar roles:', err);
    res.status(500).json({ error: 'Error al asignar roles al usuario' });
  }
});

// ============================================================
// ROLES
// ============================================================

// GET /roles - List roles with permissions
router.get('/roles', async (req, res) => {
  try {
    const roles = await Role.findAll({
      include: [{
        model: Permission,
        through: { attributes: [] }
      }],
      order: [['name', 'ASC']]
    });

    res.json({
      message: 'Roles obtenidos exitosamente',
      data: roles
    });
  } catch (err) {
    console.error('Error al listar roles:', err);
    res.status(500).json({ error: 'Error al obtener roles' });
  }
});

// POST /roles - Create role
router.post('/roles', async (req, res) => {
  try {
    const { name, description, is_system } = req.body;

    if (!name) {
      return res.status(400).json({ error: 'El nombre del rol es requerido' });
    }

    const existing = await Role.findOne({ where: { name } });
    if (existing) {
      return res.status(409).json({ error: 'Ya existe un rol con ese nombre' });
    }

    const role = await Role.create({
      name,
      description: description || null,
      is_system: is_system || false
    });

    res.status(201).json({
      message: 'Rol creado exitosamente',
      data: role
    });
  } catch (err) {
    console.error('Error al crear rol:', err);
    res.status(500).json({ error: 'Error al crear rol' });
  }
});

// PUT /roles/:id - Update role
router.put('/roles/:id', async (req, res) => {
  try {
    const role = await Role.findByPk(req.params.id);

    if (!role) {
      return res.status(404).json({ error: 'Rol no encontrado' });
    }

    const { name, description } = req.body;

    if (name && name !== role.name) {
      const existing = await Role.findOne({
        where: { name, id: { [Op.ne]: req.params.id } }
      });
      if (existing) {
        return res.status(409).json({ error: 'Ya existe un rol con ese nombre' });
      }
    }

    await role.update({ name: name || role.name, description: description !== undefined ? description : role.description });

    res.json({
      message: 'Rol actualizado exitosamente',
      data: role
    });
  } catch (err) {
    console.error('Error al actualizar rol:', err);
    res.status(500).json({ error: 'Error al actualizar rol' });
  }
});

// DELETE /roles/:id - Delete role (non-system only)
router.delete('/roles/:id', async (req, res) => {
  try {
    const role = await Role.findByPk(req.params.id);

    if (!role) {
      return res.status(404).json({ error: 'Rol no encontrado' });
    }

    if (role.is_system) {
      return res.status(403).json({ error: 'No se puede eliminar un rol del sistema' });
    }

    // Remove role-permission and user-role associations
    await RolePermission.destroy({ where: { role_id: req.params.id } });
    await UserRole.destroy({ where: { role_id: req.params.id } });
    await role.destroy();

    res.json({ message: 'Rol eliminado exitosamente' });
  } catch (err) {
    console.error('Error al eliminar rol:', err);
    res.status(500).json({ error: 'Error al eliminar rol' });
  }
});

// POST /roles/:id/permissions - Assign permissions to role
router.post('/roles/:id/permissions', async (req, res) => {
  try {
    const { permission_ids } = req.body;

    if (!Array.isArray(permission_ids) || permission_ids.length === 0) {
      return res.status(400).json({ error: 'Se requiere un arreglo de permission_ids' });
    }

    const role = await Role.findByPk(req.params.id);
    if (!role) {
      return res.status(404).json({ error: 'Rol no encontrado' });
    }

    // Verify all permissions exist
    const permissions = await Permission.findAll({ where: { id: permission_ids } });
    if (permissions.length !== permission_ids.length) {
      return res.status(400).json({ error: 'Uno o mas permisos no existen' });
    }

    // Remove existing and assign new permissions
    await RolePermission.destroy({ where: { role_id: req.params.id } });
    const rolePermissions = permission_ids.map(permission_id => ({
      role_id: req.params.id,
      permission_id
    }));
    await RolePermission.bulkCreate(rolePermissions);

    res.json({
      message: 'Permisos asignados exitosamente',
      data: { role_id: req.params.id, permission_ids }
    });
  } catch (err) {
    console.error('Error al asignar permisos:', err);
    res.status(500).json({ error: 'Error al asignar permisos al rol' });
  }
});

// ============================================================
// PERMISSIONS
// ============================================================

// GET /permissions - List all permissions
router.get('/permissions', async (req, res) => {
  try {
    const permissions = await Permission.findAll({
      order: [['name', 'ASC']]
    });

    res.json({
      message: 'Permisos obtenidos exitosamente',
      data: permissions
    });
  } catch (err) {
    console.error('Error al listar permisos:', err);
    res.status(500).json({ error: 'Error al obtener permisos' });
  }
});

// POST /permissions - Create permission
router.post('/permissions', async (req, res) => {
  try {
    const { name, description, module } = req.body;

    if (!name) {
      return res.status(400).json({ error: 'El nombre del permiso es requerido' });
    }

    const existing = await Permission.findOne({ where: { name } });
    if (existing) {
      return res.status(409).json({ error: 'Ya existe un permiso con ese nombre' });
    }

    const permission = await Permission.create({
      name,
      description: description || null,
      module: module || name.split('.')[0]
    });

    res.status(201).json({
      message: 'Permiso creado exitosamente',
      data: permission
    });
  } catch (err) {
    console.error('Error al crear permiso:', err);
    res.status(500).json({ error: 'Error al crear permiso' });
  }
});

// ============================================================
// DEPARTMENTS
// ============================================================

// GET /departments - List departments with hierarchy
router.get('/departments', async (req, res) => {
  try {
    const departments = await Department.findAll({
      include: [
        { model: Department, as: 'children' },
        { model: Department, as: 'parent' },
        {
          model: AdminUser,
          as: 'manager',
          attributes: { exclude: ['password_hash', 'secret_2fa'] }
        }
      ],
      order: [['name', 'ASC']]
    });

    res.json({
      message: 'Departamentos obtenidos exitosamente',
      data: departments
    });
  } catch (err) {
    console.error('Error al listar departamentos:', err);
    res.status(500).json({ error: 'Error al obtener departamentos' });
  }
});

// POST /departments - Create department
router.post('/departments', async (req, res) => {
  try {
    const { name, description, parent_id, manager_id } = req.body;

    if (!name) {
      return res.status(400).json({ error: 'El nombre del departamento es requerido' });
    }

    if (parent_id) {
      const parent = await Department.findByPk(parent_id);
      if (!parent) {
        return res.status(404).json({ error: 'Departamento padre no encontrado' });
      }
    }

    const department = await Department.create({
      name,
      description: description || null,
      parent_id: parent_id || null,
      manager_id: manager_id || null
    });

    res.status(201).json({
      message: 'Departamento creado exitosamente',
      data: department
    });
  } catch (err) {
    console.error('Error al crear departamento:', err);
    res.status(500).json({ error: 'Error al crear departamento' });
  }
});

// PUT /departments/:id - Update department
router.put('/departments/:id', async (req, res) => {
  try {
    const department = await Department.findByPk(req.params.id);

    if (!department) {
      return res.status(404).json({ error: 'Departamento no encontrado' });
    }

    await department.update(req.body);

    res.json({
      message: 'Departamento actualizado exitosamente',
      data: department
    });
  } catch (err) {
    console.error('Error al actualizar departamento:', err);
    res.status(500).json({ error: 'Error al actualizar departamento' });
  }
});

// ============================================================
// AUDIT LOGS
// ============================================================

// GET /audit-logs - List audit logs with pagination and filters
router.get('/audit-logs', async (req, res) => {
  try {
    const { page = 1, limit = 20, action, entity_type, user_id, date_from, date_to } = req.query;

    const where = {};
    if (action) where.action = action;
    if (entity_type) where.entity_type = entity_type;
    if (user_id) where.user_id = user_id;
    if (date_from || date_to) {
      where.created_at = {};
      if (date_from) where.created_at[Op.gte] = new Date(date_from);
      if (date_to) where.created_at[Op.lte] = new Date(date_to);
    }

    const query = paginate({
      where,
      include: [{
        model: AdminUser,
        as: 'user',
        attributes: ['id', 'full_name', 'email', 'role']
      }],
      order: [['created_at', 'DESC']]
    }, { page, limit });

    const { count, rows } = await AuditLog.findAndCountAll(query);

    res.json({
      message: 'Registros de auditoria obtenidos exitosamente',
      data: rows,
      pagination: buildPaginationMeta(count, page, limit)
    });
  } catch (err) {
    console.error('Error al listar audit logs:', err);
    res.status(500).json({ error: 'Error al obtener registros de auditoria' });
  }
});

// ============================================================
// SYSTEM CONFIG
// ============================================================

// GET /system-config - List system configs
router.get('/system-config', async (req, res) => {
  try {
    const configs = await SystemConfig.findAll({
      order: [['key', 'ASC']]
    });

    res.json({
      message: 'Configuraciones del sistema obtenidas exitosamente',
      data: configs
    });
  } catch (err) {
    console.error('Error al listar configuraciones:', err);
    res.status(500).json({ error: 'Error al obtener configuraciones del sistema' });
  }
});

// PUT /system-config/:key - Update system config
router.put('/system-config/:key', async (req, res) => {
  try {
    const { value } = req.body;

    if (value === undefined) {
      return res.status(400).json({ error: 'El valor es requerido' });
    }

    const [config, created] = await SystemConfig.findOrCreate({
      where: { key: req.params.key },
      defaults: { key: req.params.key, value }
    });

    if (!created) {
      await config.update({ value });
    }

    res.json({
      message: `Configuracion '${req.params.key}' actualizada exitosamente`,
      data: config
    });
  } catch (err) {
    console.error('Error al actualizar configuracion:', err);
    res.status(500).json({ error: 'Error al actualizar configuracion del sistema' });
  }
});

// ============================================================
// SEED ENDPOINTS
// ============================================================

// POST /seed-permissions - Seed all default permissions from constants
router.post('/seed-permissions', checkRole('SUPERADMIN'), async (req, res) => {
  try {
    let created = 0;
    let existing = 0;

    for (const permName of DEFAULT_PERMISSIONS) {
      const [, wasCreated] = await Permission.findOrCreate({
        where: { name: permName },
        defaults: {
          name: permName,
          description: permName.replace(/\./g, ' - '),
          module: permName.split('.')[0]
        }
      });
      if (wasCreated) created++;
      else existing++;
    }

    res.json({
      message: `Permisos sembrados exitosamente: ${created} creados, ${existing} ya existian`,
      data: { created, existing, total: DEFAULT_PERMISSIONS.length }
    });
  } catch (err) {
    console.error('Error al sembrar permisos:', err);
    res.status(500).json({ error: 'Error al sembrar permisos por defecto' });
  }
});

// POST /seed-roles - Seed default roles with permissions
router.post('/seed-roles', checkRole('SUPERADMIN'), async (req, res) => {
  try {
    const allPermissions = await Permission.findAll();
    const permMap = {};
    allPermissions.forEach(p => { permMap[p.name] = p.id; });

    if (allPermissions.length === 0) {
      return res.status(400).json({
        error: 'No hay permisos registrados. Ejecute /seed-permissions primero'
      });
    }

    const rolesConfig = {
      SUPERADMIN: {
        description: 'Super administrador con acceso total',
        is_system: true,
        permissions: allPermissions.map(p => p.id)
      },
      ADMIN: {
        description: 'Administrador con acceso a la mayoria de funciones',
        is_system: true,
        permissions: allPermissions
          .filter(p => !p.name.startsWith('admin.'))
          .map(p => p.id)
      },
      PARTNER: {
        description: 'Socio con acceso a funciones de partner',
        is_system: true,
        permissions: allPermissions
          .filter(p =>
            p.name.startsWith('citizens.view') ||
            p.name.startsWith('surveys.') ||
            p.name.startsWith('landing_pages.') ||
            p.name.startsWith('analytics.') ||
            p.name.startsWith('social.') ||
            p.name === 'dashboard.view' ||
            p.name === 'notifications.view' ||
            p.name === 'reports.view'
          )
          .map(p => p.id)
      },
      INSTITUTION: {
        description: 'Institucion publica con acceso a reportes y ciudadanos',
        is_system: true,
        permissions: allPermissions
          .filter(p =>
            p.name.startsWith('citizens.view') ||
            p.name.startsWith('reports.') ||
            p.name === 'dashboard.view' ||
            p.name === 'notifications.view' ||
            p.name.startsWith('institutions.')
          )
          .map(p => p.id)
      }
    };

    const results = [];

    for (const [roleName, config] of Object.entries(rolesConfig)) {
      const [role] = await Role.findOrCreate({
        where: { name: roleName },
        defaults: {
          name: roleName,
          description: config.description,
          is_system: config.is_system
        }
      });

      // Assign permissions
      await RolePermission.destroy({ where: { role_id: role.id } });
      if (config.permissions.length > 0) {
        const rolePerms = config.permissions.map(pid => ({
          role_id: role.id,
          permission_id: pid
        }));
        await RolePermission.bulkCreate(rolePerms);
      }

      results.push({
        role: roleName,
        permissions_count: config.permissions.length
      });
    }

    res.json({
      message: 'Roles por defecto sembrados exitosamente',
      data: results
    });
  } catch (err) {
    console.error('Error al sembrar roles:', err);
    res.status(500).json({ error: 'Error al sembrar roles por defecto' });
  }
});

module.exports = router;
