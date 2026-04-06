const express = require('express');
const router = express.Router();
const { Op } = require('sequelize');
const { Notification, sequelize } = require('../models');
const { authenticate } = require('../middleware/auth');
const { sendEmail } = require('../services/email');
const { sendSMS } = require('../services/sms');
const { paginate, buildPaginationMeta } = require('../utils/helpers');

// All routes require authentication
router.use(authenticate);

// GET / - List notifications with pagination and filters
router.get('/', async (req, res) => {
  try {
    const { page = 1, limit = 20, type, status, search } = req.query;

    const where = {};
    if (type) where.type = type;
    if (status) where.status = status;
    if (search) {
      where[Op.or] = [
        { title: { [Op.like]: `%${search}%` } },
        { message: { [Op.like]: `%${search}%` } }
      ];
    }

    const query = paginate({
      where,
      order: [['created_at', 'DESC']]
    }, { page, limit });

    const { count, rows } = await Notification.findAndCountAll(query);

    res.json({
      message: 'Notificaciones obtenidas exitosamente',
      data: rows,
      pagination: buildPaginationMeta(count, page, limit)
    });
  } catch (err) {
    console.error('Error al listar notificaciones:', err);
    res.status(500).json({ error: 'Error al obtener notificaciones' });
  }
});

// GET /stats - Notification stats by type and status
router.get('/stats', async (req, res) => {
  try {
    const byType = await Notification.findAll({
      attributes: [
        'type',
        [sequelize.fn('COUNT', sequelize.col('id')), 'count']
      ],
      group: ['type'],
      raw: true
    });

    const byStatus = await Notification.findAll({
      attributes: [
        'status',
        [sequelize.fn('COUNT', sequelize.col('id')), 'count']
      ],
      group: ['status'],
      raw: true
    });

    const total = await Notification.count();

    res.json({
      message: 'Estadisticas de notificaciones obtenidas exitosamente',
      data: {
        total,
        byType,
        byStatus
      }
    });
  } catch (err) {
    console.error('Error al obtener estadisticas de notificaciones:', err);
    res.status(500).json({ error: 'Error al obtener estadisticas de notificaciones' });
  }
});

// GET /:id - Get notification by ID
router.get('/:id', async (req, res) => {
  try {
    const notification = await Notification.findByPk(req.params.id);

    if (!notification) {
      return res.status(404).json({ error: 'Notificacion no encontrada' });
    }

    res.json({
      message: 'Notificacion obtenida exitosamente',
      data: notification
    });
  } catch (err) {
    console.error('Error al obtener notificacion:', err);
    res.status(500).json({ error: 'Error al obtener notificacion' });
  }
});

// POST / - Create notification manually
router.post('/', async (req, res) => {
  try {
    const { type, title, message, citizen_id, report_id, metadata } = req.body;

    if (!type || !title || !message) {
      return res.status(400).json({ error: 'Tipo, titulo y mensaje son requeridos' });
    }

    const notification = await Notification.create({
      type,
      title,
      message,
      citizen_id: citizen_id || null,
      report_id: report_id || null,
      metadata: metadata || {},
      status: 'PENDING'
    });

    res.status(201).json({
      message: 'Notificacion creada exitosamente',
      data: notification
    });
  } catch (err) {
    console.error('Error al crear notificacion:', err);
    res.status(500).json({ error: 'Error al crear notificacion' });
  }
});

// PUT /:id - Update notification
router.put('/:id', async (req, res) => {
  try {
    const notification = await Notification.findByPk(req.params.id);

    if (!notification) {
      return res.status(404).json({ error: 'Notificacion no encontrada' });
    }

    await notification.update(req.body);

    res.json({
      message: 'Notificacion actualizada exitosamente',
      data: notification
    });
  } catch (err) {
    console.error('Error al actualizar notificacion:', err);
    res.status(500).json({ error: 'Error al actualizar notificacion' });
  }
});

// DELETE /:id - Delete notification
router.delete('/:id', async (req, res) => {
  try {
    const notification = await Notification.findByPk(req.params.id);

    if (!notification) {
      return res.status(404).json({ error: 'Notificacion no encontrada' });
    }

    await notification.destroy();

    res.json({ message: 'Notificacion eliminada exitosamente' });
  } catch (err) {
    console.error('Error al eliminar notificacion:', err);
    res.status(500).json({ error: 'Error al eliminar notificacion' });
  }
});

// POST /send-email - Send email directly
router.post('/send-email', async (req, res) => {
  try {
    const { to, subject, html, text } = req.body;

    if (!to || !subject || (!html && !text)) {
      return res.status(400).json({ error: 'Destinatario, asunto y contenido son requeridos' });
    }

    const info = await sendEmail({ to, subject, html, text });

    res.json({
      message: 'Email enviado exitosamente',
      data: { messageId: info.messageId }
    });
  } catch (err) {
    console.error('Error al enviar email:', err);
    res.status(500).json({ error: 'Error al enviar email' });
  }
});

// POST /send-sms - Send SMS directly
router.post('/send-sms', async (req, res) => {
  try {
    const { to, body } = req.body;

    if (!to || !body) {
      return res.status(400).json({ error: 'Numero de telefono y mensaje son requeridos' });
    }

    const message = await sendSMS(to, body);

    res.json({
      message: 'SMS enviado exitosamente',
      data: { sid: message.sid }
    });
  } catch (err) {
    console.error('Error al enviar SMS:', err);
    res.status(500).json({ error: 'Error al enviar SMS' });
  }
});

// POST /bulk - Create bulk notifications
router.post('/bulk', async (req, res) => {
  try {
    const { notifications } = req.body;

    if (!Array.isArray(notifications) || notifications.length === 0) {
      return res.status(400).json({ error: 'Se requiere un arreglo de notificaciones' });
    }

    const results = { created: 0, errors: [] };

    for (let i = 0; i < notifications.length; i++) {
      try {
        const n = notifications[i];
        if (!n.type || !n.title || !n.message) {
          results.errors.push({ index: i, error: 'Tipo, titulo y mensaje son requeridos' });
          continue;
        }

        await Notification.create({
          type: n.type,
          title: n.title,
          message: n.message,
          citizen_id: n.citizen_id || null,
          report_id: n.report_id || null,
          metadata: n.metadata || {},
          status: 'PENDING'
        });
        results.created++;
      } catch (itemErr) {
        results.errors.push({ index: i, error: itemErr.message });
      }
    }

    res.status(201).json({
      message: `Notificaciones masivas: ${results.created} creadas, ${results.errors.length} errores`,
      data: results
    });
  } catch (err) {
    console.error('Error al crear notificaciones masivas:', err);
    res.status(500).json({ error: 'Error al crear notificaciones masivas' });
  }
});

module.exports = router;
