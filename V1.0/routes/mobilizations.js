const express = require('express');
const router = express.Router();
const { Op } = require('sequelize');
const {
  Mobilization, MobilizationAttendance, MobilizationDonation, MobilizationBudget,
  MobilizationChat, MobilizationApproval, MobilizationPostReport, MobilizationInterested,
  Citizen
} = require('../models');
const { authenticate } = require('../middleware/auth');
const claudeService = require('../services/claude');
const socketService = require('../services/socket');
const helpers = require('../utils/helpers');

// GET / - Listar movilizaciones con paginacion y filtros
router.get('/', authenticate, async (req, res) => {
  try {
    const { page = 1, limit = 20, status, cause_category, province } = req.query;

    const where = { active: true };
    if (status) where.status = status;
    if (cause_category) where.cause_category = cause_category;
    if (province) where.province = province;

    const { count, rows } = await Mobilization.findAndCountAll({
      where,
      ...helpers.paginate({}, { page, limit }),
      include: [
        { model: Citizen, as: 'creator', attributes: ['id', 'full_name', 'last_name', 'cedula'] }
      ],
      order: [['mobilization_date', 'DESC']]
    });

    // Incluir conteo de confirmados
    const data = rows.map(m => {
      const mob = m.toJSON();
      mob.confirmed_count = mob.confirmed_attendance || 0;
      return mob;
    });

    res.json({
      data,
      pagination: helpers.buildPaginationMeta(count, page, limit)
    });
  } catch (err) {
    console.error('Error al listar movilizaciones:', err);
    res.status(500).json({ error: 'Error al obtener las movilizaciones' });
  }
});

// GET /:id - Detalle de movilizacion
router.get('/:id', authenticate, async (req, res) => {
  try {
    const mobilization = await Mobilization.findByPk(req.params.id, {
      include: [
        { model: Citizen, as: 'creator', attributes: ['id', 'full_name', 'last_name', 'cedula'] },
        { model: MobilizationAttendance },
        { model: MobilizationDonation },
        { model: MobilizationBudget }
      ]
    });

    if (!mobilization) {
      return res.status(404).json({ error: 'Movilizacion no encontrada' });
    }

    // Conteo de mensajes de chat
    const chatCount = await MobilizationChat.count({
      where: { mobilization_id: req.params.id }
    });

    const result = mobilization.toJSON();
    result.chat_count = chatCount;

    res.json({ data: result });
  } catch (err) {
    console.error('Error al obtener movilizacion:', err);
    res.status(500).json({ error: 'Error al obtener la movilizacion' });
  }
});

// POST / - Crear movilizacion
router.post('/', authenticate, async (req, res) => {
  try {
    const {
      title, description, cause_category, mobilization_date, start_time,
      estimated_duration_hours, location, full_address, province,
      geographic_zone, geofence_radius_meters, attendance_goal,
      needed_budget, requires_biometric, allows_anonymous, public_visible,
      manifesto_url, image_urls, video_url
    } = req.body;

    if (!title || !cause_category || !mobilization_date || !location || !full_address) {
      return res.status(400).json({ error: 'title, cause_category, mobilization_date, location y full_address son requeridos' });
    }

    const slug = helpers.slugify(title) + '-' + Date.now();

    const mobilization = await Mobilization.create({
      title,
      description,
      slug,
      cause_category,
      creator_id: req.user.id,
      creator_type: req.user.role || 'CITIZEN',
      mobilization_date,
      start_time,
      estimated_duration_hours,
      location,
      full_address,
      province,
      geographic_zone,
      geofence_radius_meters,
      attendance_goal,
      needed_budget,
      requires_biometric,
      allows_anonymous,
      public_visible,
      manifesto_url,
      image_urls,
      video_url
    });

    // Evaluacion automatica con IA
    try {
      const evaluation = await claudeService.evaluateMobilization(mobilization);
      await mobilization.update({
        status: evaluation.recommendation === 'APROBAR' ? 'AI_APPROVED' : 'PENDING_REVIEW'
      });
    } catch (aiErr) {
      console.error('Error en evaluacion IA:', aiErr);
      // Continuar sin evaluacion IA
    }

    res.status(201).json({
      message: 'Movilizacion creada exitosamente',
      data: mobilization
    });
  } catch (err) {
    console.error('Error al crear movilizacion:', err);
    res.status(500).json({ error: 'Error al crear la movilizacion' });
  }
});

// PUT /:id - Actualizar movilizacion
router.put('/:id', authenticate, async (req, res) => {
  try {
    const mobilization = await Mobilization.findByPk(req.params.id);
    if (!mobilization) {
      return res.status(404).json({ error: 'Movilizacion no encontrada' });
    }

    const allowedFields = [
      'title', 'description', 'cause_category', 'mobilization_date', 'start_time',
      'estimated_duration_hours', 'location', 'full_address', 'province',
      'geographic_zone', 'geofence_radius_meters', 'attendance_goal',
      'needed_budget', 'requires_biometric', 'allows_anonymous', 'public_visible',
      'manifesto_url', 'image_urls', 'video_url'
    ];

    const updateData = {};
    allowedFields.forEach(field => {
      if (req.body[field] !== undefined) updateData[field] = req.body[field];
    });

    if (updateData.title) {
      updateData.slug = helpers.slugify(updateData.title) + '-' + Date.now();
    }

    await mobilization.update(updateData);

    res.json({
      message: 'Movilizacion actualizada exitosamente',
      data: mobilization
    });
  } catch (err) {
    console.error('Error al actualizar movilizacion:', err);
    res.status(500).json({ error: 'Error al actualizar la movilizacion' });
  }
});

// DELETE /:id - Eliminar movilizacion
router.delete('/:id', authenticate, async (req, res) => {
  try {
    const mobilization = await Mobilization.findByPk(req.params.id);
    if (!mobilization) {
      return res.status(404).json({ error: 'Movilizacion no encontrada' });
    }

    await mobilization.update({ active: false });

    res.json({ message: 'Movilizacion eliminada exitosamente' });
  } catch (err) {
    console.error('Error al eliminar movilizacion:', err);
    res.status(500).json({ error: 'Error al eliminar la movilizacion' });
  }
});

// PUT /:id/approve - Admin aprueba movilizacion
router.put('/:id/approve', authenticate, async (req, res) => {
  try {
    const mobilization = await Mobilization.findByPk(req.params.id);
    if (!mobilization) {
      return res.status(404).json({ error: 'Movilizacion no encontrada' });
    }

    const { cause_clarity_score, legality_score, documentation_score, fraud_risk_score, reason, internal_notes } = req.body;

    const totalScore = (cause_clarity_score || 0) + (legality_score || 0) + (documentation_score || 0) + (fraud_risk_score || 0);

    const approval = await MobilizationApproval.create({
      mobilization_id: mobilization.id,
      admin_id: req.user.id,
      cause_clarity_score,
      legality_score,
      documentation_score,
      fraud_risk_score,
      total_score: totalScore,
      decision: 'APPROVED',
      reason,
      internal_notes
    });

    await mobilization.update({
      status: 'APPROVED',
      approval_date: new Date(),
      approved_by: req.user.id
    });

    res.json({
      message: 'Movilizacion aprobada exitosamente',
      data: { mobilization, approval }
    });
  } catch (err) {
    console.error('Error al aprobar movilizacion:', err);
    res.status(500).json({ error: 'Error al aprobar la movilizacion' });
  }
});

// PUT /:id/reject - Admin rechaza movilizacion
router.put('/:id/reject', authenticate, async (req, res) => {
  try {
    const mobilization = await Mobilization.findByPk(req.params.id);
    if (!mobilization) {
      return res.status(404).json({ error: 'Movilizacion no encontrada' });
    }

    const { reason, internal_notes } = req.body;

    if (!reason) {
      return res.status(400).json({ error: 'El motivo de rechazo es requerido' });
    }

    const approval = await MobilizationApproval.create({
      mobilization_id: mobilization.id,
      admin_id: req.user.id,
      decision: 'REJECTED',
      reason,
      internal_notes
    });

    await mobilization.update({
      status: 'REJECTED',
      rejection_notes: reason
    });

    res.json({
      message: 'Movilizacion rechazada',
      data: { mobilization, approval }
    });
  } catch (err) {
    console.error('Error al rechazar movilizacion:', err);
    res.status(500).json({ error: 'Error al rechazar la movilizacion' });
  }
});

// POST /:id/attend - Ciudadano confirma asistencia
router.post('/:id/attend', authenticate, async (req, res) => {
  try {
    const mobilization = await Mobilization.findByPk(req.params.id);
    if (!mobilization) {
      return res.status(404).json({ error: 'Movilizacion no encontrada' });
    }

    const existing = await MobilizationAttendance.findOne({
      where: { mobilization_id: mobilization.id, citizen_id: req.user.id }
    });

    if (existing) {
      return res.status(409).json({ error: 'Ya confirmaste tu asistencia a esta movilizacion' });
    }

    const attendance = await MobilizationAttendance.create({
      mobilization_id: mobilization.id,
      citizen_id: req.user.id,
      confirmation_type: req.body.confirmation_type || 'DIGITAL',
      confirmation_ip: req.ip,
      device_hash: req.body.device_hash
    });

    await mobilization.update({
      confirmed_attendance: (mobilization.confirmed_attendance || 0) + 1
    });

    // Emitir evento por socket
    socketService.emitToMobilization(mobilization.id, 'attendance_confirmed', {
      mobilization_id: mobilization.id,
      citizen_id: req.user.id,
      confirmed_attendance: mobilization.confirmed_attendance + 1
    });

    res.status(201).json({
      message: 'Asistencia confirmada exitosamente',
      data: attendance
    });
  } catch (err) {
    console.error('Error al confirmar asistencia:', err);
    res.status(500).json({ error: 'Error al confirmar la asistencia' });
  }
});

// POST /:id/checkin - Check-in en el evento (QR o GPS)
router.post('/:id/checkin', authenticate, async (req, res) => {
  try {
    const { method, event_location } = req.body;

    if (!method) {
      return res.status(400).json({ error: 'El metodo de check-in es requerido (QR o GPS)' });
    }

    const attendance = await MobilizationAttendance.findOne({
      where: { mobilization_id: req.params.id, citizen_id: req.user.id }
    });

    if (!attendance) {
      return res.status(404).json({ error: 'No se encontro registro de asistencia. Debes confirmar primero' });
    }

    if (attendance.checkin_timestamp) {
      return res.status(409).json({ error: 'Ya realizaste check-in en este evento' });
    }

    await attendance.update({
      checkin_timestamp: new Date(),
      checkin_method: method,
      qr_scanned: method === 'QR',
      qr_scan_date: method === 'QR' ? new Date() : null,
      event_location: event_location || null
    });

    // Actualizar conteo de asistentes reales
    const mobilization = await Mobilization.findByPk(req.params.id);
    if (mobilization) {
      await mobilization.update({
        actual_attendees: (mobilization.actual_attendees || 0) + 1
      });
    }

    res.json({
      message: 'Check-in realizado exitosamente',
      data: attendance
    });
  } catch (err) {
    console.error('Error al hacer check-in:', err);
    res.status(500).json({ error: 'Error al realizar el check-in' });
  }
});

// POST /:id/donate - Crear donacion
router.post('/:id/donate', authenticate, async (req, res) => {
  try {
    const mobilization = await Mobilization.findByPk(req.params.id);
    if (!mobilization) {
      return res.status(404).json({ error: 'Movilizacion no encontrada' });
    }

    const { amount, payment_method, payment_provider, transaction_id, currency } = req.body;

    if (!amount || !payment_method) {
      return res.status(400).json({ error: 'amount y payment_method son requeridos' });
    }

    const donation = await MobilizationDonation.create({
      mobilization_id: mobilization.id,
      donor_id: req.user.id,
      amount,
      currency: currency || 'DOP',
      payment_method,
      payment_provider,
      transaction_id,
      donation_ip: req.ip
    });

    // Actualizar presupuesto recaudado
    const newRaised = parseFloat(mobilization.raised_budget || 0) + parseFloat(amount);
    await mobilization.update({
      raised_budget: newRaised,
      donor_count: (mobilization.donor_count || 0) + 1
    });

    res.status(201).json({
      message: 'Donacion registrada exitosamente',
      data: donation
    });
  } catch (err) {
    console.error('Error al registrar donacion:', err);
    res.status(500).json({ error: 'Error al registrar la donacion' });
  }
});

// GET /:id/budget - Desglose de presupuesto
router.get('/:id/budget', authenticate, async (req, res) => {
  try {
    const mobilization = await Mobilization.findByPk(req.params.id);
    if (!mobilization) {
      return res.status(404).json({ error: 'Movilizacion no encontrada' });
    }

    const items = await MobilizationBudget.findAll({
      where: { mobilization_id: req.params.id },
      order: [['createdAt', 'ASC']]
    });

    res.json({
      data: {
        needed_budget: mobilization.needed_budget,
        raised_budget: mobilization.raised_budget,
        items
      }
    });
  } catch (err) {
    console.error('Error al obtener presupuesto:', err);
    res.status(500).json({ error: 'Error al obtener el presupuesto' });
  }
});

// POST /:id/budget - Crear item de presupuesto
router.post('/:id/budget', authenticate, async (req, res) => {
  try {
    const mobilization = await Mobilization.findByPk(req.params.id);
    if (!mobilization) {
      return res.status(404).json({ error: 'Movilizacion no encontrada' });
    }

    const { item_name, budgeted_amount, spent_amount, receipt_url, expense_description } = req.body;

    if (!item_name) {
      return res.status(400).json({ error: 'item_name es requerido' });
    }

    const item = await MobilizationBudget.create({
      mobilization_id: mobilization.id,
      item_name,
      budgeted_amount,
      spent_amount,
      receipt_url,
      expense_description
    });

    res.status(201).json({
      message: 'Item de presupuesto creado exitosamente',
      data: item
    });
  } catch (err) {
    console.error('Error al crear item de presupuesto:', err);
    res.status(500).json({ error: 'Error al crear el item de presupuesto' });
  }
});

// PUT /:id/budget/:budgetId - Actualizar item de presupuesto
router.put('/:id/budget/:budgetId', authenticate, async (req, res) => {
  try {
    const item = await MobilizationBudget.findOne({
      where: { id: req.params.budgetId, mobilization_id: req.params.id }
    });

    if (!item) {
      return res.status(404).json({ error: 'Item de presupuesto no encontrado' });
    }

    const { item_name, budgeted_amount, spent_amount, receipt_url, expense_description, published } = req.body;

    await item.update({
      ...(item_name && { item_name }),
      ...(budgeted_amount !== undefined && { budgeted_amount }),
      ...(spent_amount !== undefined && { spent_amount }),
      ...(receipt_url !== undefined && { receipt_url }),
      ...(expense_description !== undefined && { expense_description }),
      ...(published !== undefined && { published })
    });

    res.json({
      message: 'Item de presupuesto actualizado exitosamente',
      data: item
    });
  } catch (err) {
    console.error('Error al actualizar item de presupuesto:', err);
    res.status(500).json({ error: 'Error al actualizar el item de presupuesto' });
  }
});

// GET /:id/chat - Obtener mensajes de chat de movilizacion
router.get('/:id/chat', authenticate, async (req, res) => {
  try {
    const { page = 1, limit = 50 } = req.query;

    const mobilization = await Mobilization.findByPk(req.params.id);
    if (!mobilization) {
      return res.status(404).json({ error: 'Movilizacion no encontrada' });
    }

    const { count, rows } = await MobilizationChat.findAndCountAll({
      where: { mobilization_id: req.params.id },
      ...helpers.paginate({}, { page, limit }),
      include: [{ model: Citizen, attributes: ['id', 'full_name', 'last_name', 'cedula'] }],
      order: [['createdAt', 'ASC']]
    });

    res.json({
      data: rows,
      pagination: helpers.buildPaginationMeta(count, page, limit)
    });
  } catch (err) {
    console.error('Error al obtener chat:', err);
    res.status(500).json({ error: 'Error al obtener los mensajes del chat' });
  }
});

// POST /:id/chat - Enviar mensaje de chat en movilizacion
router.post('/:id/chat', authenticate, async (req, res) => {
  try {
    const mobilization = await Mobilization.findByPk(req.params.id);
    if (!mobilization) {
      return res.status(404).json({ error: 'Movilizacion no encontrada' });
    }

    const { message } = req.body;

    if (!message) {
      return res.status(400).json({ error: 'El mensaje es requerido' });
    }

    const chatMessage = await MobilizationChat.create({
      mobilization_id: mobilization.id,
      user_id: req.user.id,
      message,
      user_type: req.user.role || 'CITIZEN'
    });

    // Emitir por socket
    socketService.emitToMobilization(mobilization.id, 'mob_chat_new', {
      mobilization_id: mobilization.id,
      message: chatMessage
    });

    res.status(201).json({
      message: 'Mensaje enviado exitosamente',
      data: chatMessage
    });
  } catch (err) {
    console.error('Error al enviar mensaje de chat:', err);
    res.status(500).json({ error: 'Error al enviar el mensaje' });
  }
});

// POST /:id/interested - Marcar ciudadano como interesado
router.post('/:id/interested', authenticate, async (req, res) => {
  try {
    const mobilization = await Mobilization.findByPk(req.params.id);
    if (!mobilization) {
      return res.status(404).json({ error: 'Movilizacion no encontrada' });
    }

    const existing = await MobilizationInterested.findOne({
      where: { mobilization_id: mobilization.id, citizen_id: req.user.id }
    });

    if (existing) {
      return res.status(409).json({ error: 'Ya marcaste interes en esta movilizacion' });
    }

    const interested = await MobilizationInterested.create({
      mobilization_id: mobilization.id,
      citizen_id: req.user.id
    });

    res.status(201).json({
      message: 'Interes registrado exitosamente',
      data: interested
    });
  } catch (err) {
    console.error('Error al marcar interes:', err);
    res.status(500).json({ error: 'Error al registrar el interes' });
  }
});

// POST /:id/post-report - Crear reporte post-movilizacion
router.post('/:id/post-report', authenticate, async (req, res) => {
  try {
    const mobilization = await Mobilization.findByPk(req.params.id);
    if (!mobilization) {
      return res.status(404).json({ error: 'Movilizacion no encontrada' });
    }

    const existingReport = await MobilizationPostReport.findOne({
      where: { mobilization_id: mobilization.id }
    });

    if (existingReport) {
      return res.status(409).json({ error: 'Ya existe un reporte para esta movilizacion' });
    }

    const {
      actual_attendees, event_photo_urls, event_video_url, narrative_report,
      lessons_learned, total_money_raised, money_used, usage_details,
      pending_budget, positive_comments, next_mobilization_requests
    } = req.body;

    const report = await MobilizationPostReport.create({
      mobilization_id: mobilization.id,
      organizer_id: req.user.id,
      actual_attendees,
      event_photo_urls,
      event_video_url,
      narrative_report,
      lessons_learned,
      total_money_raised,
      money_used,
      usage_details,
      pending_budget,
      positive_comments,
      next_mobilization_requests
    });

    // Actualizar asistentes reales en la movilizacion
    if (actual_attendees) {
      await mobilization.update({ actual_attendees });
    }

    res.status(201).json({
      message: 'Reporte post-movilizacion creado exitosamente',
      data: report
    });
  } catch (err) {
    console.error('Error al crear reporte post-movilizacion:', err);
    res.status(500).json({ error: 'Error al crear el reporte post-movilizacion' });
  }
});

// GET /:id/stats - Estadisticas de la movilizacion
router.get('/:id/stats', authenticate, async (req, res) => {
  try {
    const { sequelize } = require('../models');

    const mobilization = await Mobilization.findByPk(req.params.id);
    if (!mobilization) {
      return res.status(404).json({ error: 'Movilizacion no encontrada' });
    }

    // Asistentes
    const totalConfirmed = await MobilizationAttendance.count({
      where: { mobilization_id: req.params.id }
    });

    const totalCheckedIn = await MobilizationAttendance.count({
      where: { mobilization_id: req.params.id, checkin_timestamp: { [Op.ne]: null } }
    });

    // Donaciones
    const donationStats = await MobilizationDonation.findOne({
      where: { mobilization_id: req.params.id },
      attributes: [
        [sequelize.fn('COUNT', sequelize.col('id')), 'total_donations'],
        [sequelize.fn('SUM', sequelize.col('amount')), 'total_amount']
      ],
      raw: true
    });

    // Presupuesto utilizado
    const budgetStats = await MobilizationBudget.findOne({
      where: { mobilization_id: req.params.id },
      attributes: [
        [sequelize.fn('SUM', sequelize.col('budgeted_amount')), 'total_budgeted'],
        [sequelize.fn('SUM', sequelize.col('spent_amount')), 'total_spent']
      ],
      raw: true
    });

    // Actividad de chat
    const chatMessages = await MobilizationChat.count({
      where: { mobilization_id: req.params.id }
    });

    // Interesados
    const interestedCount = await MobilizationInterested.count({
      where: { mobilization_id: req.params.id }
    });

    res.json({
      data: {
        attendees: {
          confirmed: totalConfirmed,
          checked_in: totalCheckedIn,
          goal: mobilization.attendance_goal
        },
        donations: {
          total_donations: parseInt(donationStats?.total_donations) || 0,
          total_amount: parseFloat(donationStats?.total_amount) || 0
        },
        budget: {
          needed: parseFloat(mobilization.needed_budget) || 0,
          raised: parseFloat(mobilization.raised_budget) || 0,
          total_budgeted: parseFloat(budgetStats?.total_budgeted) || 0,
          total_spent: parseFloat(budgetStats?.total_spent) || 0
        },
        chat_activity: chatMessages,
        interested_count: interestedCount
      }
    });
  } catch (err) {
    console.error('Error al obtener estadisticas de movilizacion:', err);
    res.status(500).json({ error: 'Error al obtener las estadisticas de la movilizacion' });
  }
});

module.exports = router;
