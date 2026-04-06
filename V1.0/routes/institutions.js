const express = require('express');
const router = express.Router();
const { Op, fn, col, literal } = require('sequelize');
const { PublicInstitution, Report } = require('../models');
const { authenticate } = require('../middleware/auth');
const { checkRole } = require('../middleware/rbac');
const { paginate, buildPaginationMeta, generateApiKey } = require('../utils/helpers');

// Middleware: autenticacion + rol requerido
router.use(authenticate, checkRole('SUPERADMIN', 'ADMIN'));

// ============================================================
// GET / - Listar instituciones con paginacion
// ============================================================
router.get('/', async (req, res) => {
  try {
    const { page = 1, limit = 20, active, search } = req.query;
    const where = {};

    if (active !== undefined) where.active = active === 'true';
    if (search) {
      where.name = { [Op.like]: `%${search}%` };
    }

    const query = paginate({
      where,
      attributes: { exclude: ['api_key'] },
      order: [['name', 'ASC']]
    }, { page, limit });

    const { count, rows } = await PublicInstitution.findAndCountAll(query);

    res.json({
      data: rows,
      pagination: buildPaginationMeta(count, page, limit)
    });
  } catch (error) {
    console.error('Error listando instituciones:', error);
    res.status(500).json({ error: 'Error al listar las instituciones' });
  }
});

// ============================================================
// GET /:id - Obtener institucion por ID con estadisticas
// ============================================================
router.get('/:id', async (req, res) => {
  try {
    const institution = await PublicInstitution.findByPk(req.params.id, {
      attributes: { exclude: ['api_key'] }
    });

    if (!institution) {
      return res.status(404).json({ error: 'Institucion no encontrada' });
    }

    const reportCount = await Report.count({
      where: { destination_institution_id: institution.id }
    });

    const resolvedCount = await Report.count({
      where: {
        destination_institution_id: institution.id,
        status: 'RESOLVED'
      }
    });

    const avgResolution = await Report.findAll({
      where: {
        destination_institution_id: institution.id,
        status: 'RESOLVED',
        resolution_date: { [Op.not]: null },
        report_date: { [Op.not]: null }
      },
      attributes: [
        [fn('AVG', literal('TIMESTAMPDIFF(HOUR, report_date, resolution_date)')), 'avg_hours']
      ],
      raw: true
    });

    res.json({
      ...institution.toJSON(),
      stats: {
        totalReports: reportCount,
        resolvedReports: resolvedCount,
        resolutionRate: reportCount > 0 ? ((resolvedCount / reportCount) * 100).toFixed(1) : 0,
        avgResolutionHours: avgResolution[0]?.avg_hours || 0
      }
    });
  } catch (error) {
    console.error('Error obteniendo institucion:', error);
    res.status(500).json({ error: 'Error al obtener la institucion' });
  }
});

// ============================================================
// POST / - Crear institucion
// ============================================================
router.post('/', async (req, res) => {
  try {
    const data = req.body;
    const api_key = generateApiKey();

    const institution = await PublicInstitution.create({
      ...data,
      api_key
    });

    res.status(201).json(institution);
  } catch (error) {
    console.error('Error creando institucion:', error);
    res.status(500).json({ error: 'Error al crear la institucion' });
  }
});

// ============================================================
// PUT /:id - Actualizar institucion
// ============================================================
router.put('/:id', async (req, res) => {
  try {
    const institution = await PublicInstitution.findByPk(req.params.id);
    if (!institution) {
      return res.status(404).json({ error: 'Institucion no encontrada' });
    }

    // No permitir actualizar el api_key por esta ruta
    const { api_key, ...updateData } = req.body;
    await institution.update(updateData);

    res.json(institution);
  } catch (error) {
    console.error('Error actualizando institucion:', error);
    res.status(500).json({ error: 'Error al actualizar la institucion' });
  }
});

// ============================================================
// DELETE /:id - Soft delete (desactivar)
// ============================================================
router.delete('/:id', async (req, res) => {
  try {
    const institution = await PublicInstitution.findByPk(req.params.id);
    if (!institution) {
      return res.status(404).json({ error: 'Institucion no encontrada' });
    }

    await institution.update({ active: false });
    res.json({ message: 'Institucion desactivada exitosamente' });
  } catch (error) {
    console.error('Error desactivando institucion:', error);
    res.status(500).json({ error: 'Error al desactivar la institucion' });
  }
});

// ============================================================
// GET /:id/reports - Reportes asignados a la institucion
// ============================================================
router.get('/:id/reports', async (req, res) => {
  try {
    const { page = 1, limit = 20, status, priority } = req.query;

    const institution = await PublicInstitution.findByPk(req.params.id);
    if (!institution) {
      return res.status(404).json({ error: 'Institucion no encontrada' });
    }

    const where = { destination_institution_id: req.params.id };
    if (status) where.status = status;
    if (priority) where.priority = priority;

    const query = paginate({
      where,
      order: [
        [literal("FIELD(priority, 'URGENTE', 'ALTA', 'NORMAL', 'BAJA')"), 'ASC'],
        ['report_date', 'DESC']
      ]
    }, { page, limit });

    const { count, rows } = await Report.findAndCountAll(query);

    res.json({
      data: rows,
      pagination: buildPaginationMeta(count, page, limit)
    });
  } catch (error) {
    console.error('Error listando reportes de institucion:', error);
    res.status(500).json({ error: 'Error al listar los reportes de la institucion' });
  }
});

// ============================================================
// GET /:id/stats - Estadisticas de rendimiento de la institucion
// ============================================================
router.get('/:id/stats', async (req, res) => {
  try {
    const institution = await PublicInstitution.findByPk(req.params.id);
    if (!institution) {
      return res.status(404).json({ error: 'Institucion no encontrada' });
    }

    const baseWhere = { destination_institution_id: req.params.id };

    const totalReports = await Report.count({ where: baseWhere });

    const resolvedReports = await Report.count({
      where: { ...baseWhere, status: 'RESOLVED' }
    });

    const avgResolution = await Report.findAll({
      where: {
        ...baseWhere,
        status: 'RESOLVED',
        resolution_date: { [Op.not]: null },
        report_date: { [Op.not]: null }
      },
      attributes: [
        [fn('AVG', literal('TIMESTAMPDIFF(HOUR, report_date, resolution_date)')), 'avg_hours']
      ],
      raw: true
    });

    const byCategory = await Report.findAll({
      where: baseWhere,
      attributes: ['category', [fn('COUNT', col('id')), 'count']],
      group: ['category'],
      raw: true
    });

    const byStatus = await Report.findAll({
      where: baseWhere,
      attributes: ['status', [fn('COUNT', col('id')), 'count']],
      group: ['status'],
      raw: true
    });

    res.json({
      institution: { id: institution.id, name: institution.name },
      totalReports,
      resolvedReports,
      resolutionRate: totalReports > 0 ? ((resolvedReports / totalReports) * 100).toFixed(1) : 0,
      avgResolutionHours: avgResolution[0]?.avg_hours || 0,
      byCategory,
      byStatus
    });
  } catch (error) {
    console.error('Error obteniendo estadisticas de institucion:', error);
    res.status(500).json({ error: 'Error al obtener las estadisticas de la institucion' });
  }
});

// ============================================================
// POST /:id/regenerate-key - Regenerar API key
// ============================================================
router.post('/:id/regenerate-key', async (req, res) => {
  try {
    const institution = await PublicInstitution.findByPk(req.params.id);
    if (!institution) {
      return res.status(404).json({ error: 'Institucion no encontrada' });
    }

    const newKey = generateApiKey();
    await institution.update({ api_key: newKey });

    res.json({
      message: 'API key regenerada exitosamente',
      api_key: newKey
    });
  } catch (error) {
    console.error('Error regenerando API key:', error);
    res.status(500).json({ error: 'Error al regenerar la API key de la institucion' });
  }
});

module.exports = router;
