const express = require('express');
const router = express.Router();
const { Op, fn, col, literal } = require('sequelize');
const { Report, PublicInstitution, Citizen, ReportPhoto, Notification } = require('../models');
const upload = require('../middleware/upload');
const { authenticate, optionalAuth } = require('../middleware/auth');
const claudeService = require('../services/claude');
const socketService = require('../services/socket');
const emailService = require('../services/email');
const { paginate, buildPaginationMeta } = require('../utils/helpers');

// ============================================================
// GET /stats/summary - Estadisticas generales de reportes
// ============================================================
router.get('/stats/summary', authenticate, async (req, res) => {
  try {
    const byStatus = await Report.findAll({
      attributes: ['status', [fn('COUNT', col('id')), 'count']],
      group: ['status'],
      raw: true
    });

    const byPriority = await Report.findAll({
      attributes: ['priority', [fn('COUNT', col('id')), 'count']],
      group: ['priority'],
      raw: true
    });

    const byCategory = await Report.findAll({
      attributes: ['category', [fn('COUNT', col('id')), 'count']],
      group: ['category'],
      raw: true
    });

    const byProvince = await Report.findAll({
      attributes: ['province', [fn('COUNT', col('id')), 'count']],
      group: ['province'],
      raw: true
    });

    const resolved = await Report.findAll({
      where: {
        status: 'RESOLVED',
        resolution_date: { [Op.not]: null },
        report_date: { [Op.not]: null }
      },
      attributes: [
        [fn('AVG', literal('TIMESTAMPDIFF(HOUR, report_date, resolution_date)')), 'avg_resolution_hours']
      ],
      raw: true
    });

    res.json({
      byStatus,
      byPriority,
      byCategory,
      byProvince,
      avgResolutionHours: resolved[0]?.avg_resolution_hours || 0
    });
  } catch (error) {
    console.error('Error obteniendo estadisticas:', error);
    res.status(500).json({ error: 'Error al obtener las estadisticas de reportes' });
  }
});

// ============================================================
// GET /stats/map - Datos de reportes para mapa
// ============================================================
router.get('/stats/map', authenticate, async (req, res) => {
  try {
    const { status, category, priority } = req.query;
    const where = {};

    if (status) where.status = status;
    if (category) where.category = category;
    if (priority) where.priority = priority;

    const reports = await Report.findAll({
      where,
      attributes: ['id', 'location', 'category', 'status', 'priority'],
      raw: true
    });

    const mapData = reports.map(r => {
      const loc = typeof r.location === 'string' ? JSON.parse(r.location) : r.location;
      return {
        id: r.id,
        lat: loc?.lat || loc?.latitude || null,
        lng: loc?.lng || loc?.longitude || null,
        category: r.category,
        status: r.status,
        priority: r.priority
      };
    });

    res.json(mapData);
  } catch (error) {
    console.error('Error obteniendo datos de mapa:', error);
    res.status(500).json({ error: 'Error al obtener datos para el mapa' });
  }
});

// ============================================================
// GET / - Listar reportes con paginacion y filtros
// ============================================================
router.get('/', authenticate, async (req, res) => {
  try {
    const { page = 1, limit = 20, status, priority, category, province, institution_id } = req.query;
    const where = {};

    if (status) where.status = status;
    if (priority) where.priority = priority;
    if (category) where.category = category;
    if (province) where.province = province;
    if (institution_id) where.destination_institution_id = institution_id;

    const query = paginate({
      where,
      include: [
        { model: PublicInstitution, as: 'institution', attributes: ['id', 'name'] },
        { model: Citizen, attributes: ['id', 'full_name', 'last_name', 'cedula'] }
      ],
      order: [['created_at', 'DESC']]
    }, { page, limit });

    const { count, rows } = await Report.findAndCountAll(query);

    res.json({
      data: rows,
      pagination: buildPaginationMeta(count, page, limit)
    });
  } catch (error) {
    console.error('Error listando reportes:', error);
    res.status(500).json({ error: 'Error al listar los reportes' });
  }
});

// ============================================================
// GET /:id - Obtener reporte por ID
// ============================================================
router.get('/:id', authenticate, async (req, res) => {
  try {
    const report = await Report.findByPk(req.params.id, {
      include: [
        { model: PublicInstitution, as: 'institution' },
        { model: Citizen, attributes: { exclude: ['password_hash'] } },
        { model: ReportPhoto }
      ]
    });

    if (!report) {
      return res.status(404).json({ error: 'Reporte no encontrado' });
    }

    res.json(report);
  } catch (error) {
    console.error('Error obteniendo reporte:', error);
    res.status(500).json({ error: 'Error al obtener el reporte' });
  }
});

// ============================================================
// POST / - Crear reporte (auth opcional)
// ============================================================
router.post('/', optionalAuth, async (req, res) => {
  try {
    const data = req.body;

    // Auto-clasificar usando Claude
    let classification = {};
    try {
      classification = await claudeService.classifyReport(data.description);
    } catch (aiError) {
      console.error('Error en clasificacion IA:', aiError);
    }

    const report = await Report.create({
      ...data,
      category: data.category || classification.category || 'other',
      subcategory: data.subcategory || classification.subcategory || '',
      priority: data.priority || classification.priority || 'NORMAL',
      status: 'CREATED',
      report_date: new Date(),
      report_ip: req.ip
    });

    // Crear notificacion para la institucion destino
    if (report.destination_institution_id) {
      try {
        await Notification.create({
          type: 'NEW_REPORT',
          title: 'Nuevo reporte ciudadano',
          message: `Se ha recibido un nuevo reporte en la categoria ${report.category}`,
          report_id: report.id,
          citizen_id: report.citizen_id,
          read: false
        });
      } catch (notifError) {
        console.error('Error creando notificacion:', notifError);
      }
    }

    // Emitir evento por socket
    socketService.emitToAll('new_report', {
      id: report.id,
      category: report.category,
      status: report.status,
      priority: report.priority,
      province: report.province
    });

    res.status(201).json(report);
  } catch (error) {
    console.error('Error creando reporte:', error);
    res.status(500).json({ error: 'Error al crear el reporte' });
  }
});

// ============================================================
// PUT /:id - Actualizar reporte
// ============================================================
router.put('/:id', authenticate, async (req, res) => {
  try {
    const report = await Report.findByPk(req.params.id);
    if (!report) {
      return res.status(404).json({ error: 'Reporte no encontrado' });
    }

    await report.update(req.body);
    res.json(report);
  } catch (error) {
    console.error('Error actualizando reporte:', error);
    res.status(500).json({ error: 'Error al actualizar el reporte' });
  }
});

// ============================================================
// PUT /:id/status - Actualizar estado del reporte
// ============================================================
router.put('/:id/status', authenticate, async (req, res) => {
  try {
    const { status, resolution_note } = req.body;
    const report = await Report.findByPk(req.params.id, {
      include: [{ model: Citizen }]
    });

    if (!report) {
      return res.status(404).json({ error: 'Reporte no encontrado' });
    }

    // Validar transicion de estado
    const validTransitions = {
      CREATED: ['SENT'],
      SENT: ['IN_PROGRESS'],
      IN_PROGRESS: ['RESOLVED', 'REJECTED']
    };

    const allowed = validTransitions[report.status];
    if (!allowed || !allowed.includes(status)) {
      return res.status(400).json({
        error: `Transicion de estado no permitida: ${report.status} -> ${status}`
      });
    }

    const updateData = { status };

    if (status === 'SENT') {
      updateData.institution_send_date = new Date();
    }

    if (status === 'RESOLVED' || status === 'REJECTED') {
      updateData.resolution_date = new Date();
      updateData.resolved_by_user_id = req.user.id;
      if (resolution_note) updateData.resolution_note = resolution_note;
    }

    await report.update(updateData);

    // Notificar al ciudadano
    if (report.citizen_id) {
      try {
        await Notification.create({
          type: 'REPORT_STATUS_UPDATE',
          title: 'Actualizacion de tu reporte',
          message: `Tu reporte ha sido actualizado al estado: ${status}`,
          report_id: report.id,
          citizen_id: report.citizen_id,
          read: false
        });

        // Enviar email si el ciudadano tiene email
        if (report.Citizen?.email) {
          await emailService.sendEmail({
            to: report.Citizen.email,
            subject: `Actualizacion de tu reporte - ${status}`,
            html: `<p>Hola ${report.Citizen.full_name || ''},</p>
                   <p>Tu reporte ha sido actualizado al estado: <strong>${status}</strong></p>
                   ${resolution_note ? `<p>Nota: ${resolution_note}</p>` : ''}
                   <p>Gracias por tu participacion ciudadana.</p>`
          });
        }
      } catch (notifError) {
        console.error('Error enviando notificacion:', notifError);
      }
    }

    // Emitir evento por socket
    socketService.emitToAll('report_status_update', {
      id: report.id,
      status,
      previousStatus: report.status
    });

    res.json(report);
  } catch (error) {
    console.error('Error actualizando estado del reporte:', error);
    res.status(500).json({ error: 'Error al actualizar el estado del reporte' });
  }
});

// ============================================================
// PUT /:id/assign - Asignar reporte a institucion
// ============================================================
router.put('/:id/assign', authenticate, async (req, res) => {
  try {
    const { institution_id } = req.body;
    const report = await Report.findByPk(req.params.id);

    if (!report) {
      return res.status(404).json({ error: 'Reporte no encontrado' });
    }

    const institution = await PublicInstitution.findByPk(institution_id);
    if (!institution) {
      return res.status(404).json({ error: 'Institucion no encontrada' });
    }

    await report.update({
      destination_institution_id: institution_id,
      institution_name: institution.name
    });

    // Notificar a la institucion
    socketService.emitToInstitution(institution_id, 'report_assigned', {
      id: report.id,
      category: report.category,
      priority: report.priority
    });

    res.json(report);
  } catch (error) {
    console.error('Error asignando reporte:', error);
    res.status(500).json({ error: 'Error al asignar el reporte a la institucion' });
  }
});

// ============================================================
// DELETE /:id - Eliminar reporte
// ============================================================
router.delete('/:id', authenticate, async (req, res) => {
  try {
    const report = await Report.findByPk(req.params.id);
    if (!report) {
      return res.status(404).json({ error: 'Reporte no encontrado' });
    }

    await report.destroy();
    res.json({ message: 'Reporte eliminado exitosamente' });
  } catch (error) {
    console.error('Error eliminando reporte:', error);
    res.status(500).json({ error: 'Error al eliminar el reporte' });
  }
});

// ============================================================
// POST /:id/photos - Subir fotos al reporte (max 5)
// ============================================================
router.post('/:id/photos', authenticate, upload.array('photos', 5), async (req, res) => {
  try {
    const report = await Report.findByPk(req.params.id);
    if (!report) {
      return res.status(404).json({ error: 'Reporte no encontrado' });
    }

    if (!req.files || req.files.length === 0) {
      return res.status(400).json({ error: 'No se proporcionaron archivos' });
    }

    const photos = await Promise.all(
      req.files.map(file =>
        ReportPhoto.create({
          report_id: report.id,
          filename: file.filename,
          original_name: file.originalname,
          mimetype: file.mimetype,
          size: file.size,
          path: file.path
        })
      )
    );

    res.status(201).json({
      message: `${photos.length} foto(s) subida(s) exitosamente`,
      photos
    });
  } catch (error) {
    console.error('Error subiendo fotos:', error);
    res.status(500).json({ error: 'Error al subir las fotos del reporte' });
  }
});

// ============================================================
// POST /analyze-ai - Analizar lote de reportes con IA
// ============================================================
router.post('/analyze-ai', authenticate, async (req, res) => {
  try {
    const { report_ids, filters } = req.body;
    let where = {};

    if (report_ids && report_ids.length > 0) {
      where.id = { [Op.in]: report_ids };
    } else if (filters) {
      if (filters.status) where.status = filters.status;
      if (filters.category) where.category = filters.category;
      if (filters.province) where.province = filters.province;
      if (filters.date_from) where.report_date = { ...where.report_date, [Op.gte]: filters.date_from };
      if (filters.date_to) where.report_date = { ...where.report_date, [Op.lte]: filters.date_to };
    }

    const reports = await Report.findAll({
      where,
      attributes: ['id', 'category', 'subcategory', 'description', 'province', 'status', 'priority', 'report_date'],
      limit: 100,
      raw: true
    });

    if (reports.length === 0) {
      return res.status(400).json({ error: 'No se encontraron reportes para analizar' });
    }

    const analysis = await claudeService.analyzeReports(reports);

    res.json({
      total_analyzed: reports.length,
      analysis
    });
  } catch (error) {
    console.error('Error analizando reportes con IA:', error);
    res.status(500).json({ error: 'Error al analizar los reportes con inteligencia artificial' });
  }
});

module.exports = router;
