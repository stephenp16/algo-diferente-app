const express = require('express');
const router = express.Router();
const { Op } = require('sequelize');
const db = require('../models');
const { ChatConversation, ChatMessage, ChatEscalation, ChatKnowledgeBase, ChatResponseAnalytics, Citizen } = db;
const { authenticate } = require('../middleware/auth');
const claudeService = require('../services/claude');
const helpers = require('../utils/helpers');
const socketService = require('../services/socket');

/**
 * POST /admin-message - Chatbot v2 con Tool Use (Phase 6)
 * Requiere auth. Si user.role es SUPERADMIN/ADMIN, habilita read_code_files.
 * Para todos los usuarios, habilita query_database (SELECT-only).
 */
router.post('/admin-message', authenticate, async (req, res) => {
  try {
    const { conversation_id, message } = req.body || {};
    if (!message) return res.status(400).json({ error: 'message requerido' });

    let conversation = null;
    if (conversation_id) {
      conversation = await ChatConversation.findByPk(conversation_id);
    }
    if (!conversation) {
      conversation = await ChatConversation.create({
        platform: 'web_admin',
        status: 'active',
        message_count: 0
      });
    }

    // Cargar historial reciente (max 20 ultimos)
    const history = await ChatMessage.findAll({
      where: { conversation_id: conversation.id },
      order: [['createdAt', 'ASC']],
      limit: 20
    });
    const conversationHistory = history.map(m => ({
      role: m.sender === 'user' ? 'user' : 'assistant',
      content: m.message_text
    }));
    conversationHistory.push({ role: 'user', content: message });

    // Persistir mensaje del usuario
    await ChatMessage.create({
      conversation_id: conversation.id,
      sender: 'user',
      message_text: message
    });

    // Llamar al chatbot v2
    const result = await claudeService.chatbotResponseV2(conversationHistory, req.user, db);

    // Persistir respuesta
    await ChatMessage.create({
      conversation_id: conversation.id,
      sender: 'bot',
      message_text: result.response,
      metadata: { tools_used: result.tools_used }
    });

    await conversation.update({
      message_count: (conversation.message_count || 0) + 2,
      last_message_at: new Date()
    });

    res.json({
      conversation_id: conversation.id,
      response: result.response,
      tools_used: result.tools_used,
      mode: (req.user.role === 'SUPERADMIN' || req.user.role === 'ADMIN') ? 'admin_full' : 'data_only'
    });
  } catch (err) {
    console.error('[chatbot admin-message] error:', err);
    res.status(500).json({ error: err.message || 'Error procesando mensaje' });
  }
});

// POST /message - Enviar mensaje al chatbot
router.post('/message', async (req, res) => {
  try {
    const { conversation_id, message, citizen_id, platform } = req.body;

    if (!message) {
      return res.status(400).json({ error: 'El mensaje es requerido' });
    }

    // Buscar o crear conversacion
    let conversation;
    if (conversation_id) {
      conversation = await ChatConversation.findByPk(conversation_id);
      if (!conversation) {
        return res.status(404).json({ error: 'Conversacion no encontrada' });
      }
    } else {
      conversation = await ChatConversation.create({
        citizen_id: citizen_id || null,
        platform: platform || 'web',
        start_date: new Date()
      });
    }

    // Guardar mensaje del usuario
    const userMessage = await ChatMessage.create({
      conversation_id: conversation.id,
      type: 'USER',
      message_text: message
    });

    // Obtener historial de la conversacion
    const previousMessages = await ChatMessage.findAll({
      where: { conversation_id: conversation.id },
      order: [['createdAt', 'ASC']],
      limit: 20
    });

    const conversationHistory = previousMessages.map(m => ({
      role: m.type === 'USER' ? 'user' : 'assistant',
      content: m.message_text
    }));

    // Obtener base de conocimiento para contexto
    const kbEntries = await ChatKnowledgeBase.findAll({
      where: { active: true },
      attributes: ['canonical_question', 'response_template', 'category']
    });

    const knowledgeBase = kbEntries.map(e =>
      `[${e.category}] P: ${e.canonical_question}\nR: ${e.response_template}`
    ).join('\n\n');

    // Obtener respuesta del chatbot
    const botResponseText = await claudeService.chatbotResponse(conversationHistory, knowledgeBase);

    // Guardar respuesta del bot
    const botMessage = await ChatMessage.create({
      conversation_id: conversation.id,
      type: 'BOT',
      message_text: botResponseText
    });

    // Actualizar estadisticas de conversacion
    await conversation.update({
      message_count: (conversation.message_count || 0) + 2,
      turn_count: (conversation.turn_count || 0) + 1
    });

    res.json({
      data: {
        conversation_id: conversation.id,
        user_message: userMessage,
        bot_response: botMessage
      }
    });
  } catch (err) {
    console.error('Error al procesar mensaje del chatbot:', err);
    res.status(500).json({ error: 'Error al procesar el mensaje' });
  }
});

// GET /conversations - Listar conversaciones
router.get('/conversations', authenticate, async (req, res) => {
  try {
    const { page = 1, limit = 20 } = req.query;

    const { count, rows } = await ChatConversation.findAndCountAll({
      ...helpers.paginate({}, { page, limit }),
      include: [{ model: Citizen, attributes: ['id', 'full_name', 'last_name', 'cedula'] }],
      order: [['createdAt', 'DESC']]
    });

    res.json({
      data: rows,
      pagination: helpers.buildPaginationMeta(count, page, limit)
    });
  } catch (err) {
    console.error('Error al listar conversaciones:', err);
    res.status(500).json({ error: 'Error al obtener las conversaciones' });
  }
});

// GET /conversations/:id - Obtener conversacion con todos los mensajes
router.get('/conversations/:id', authenticate, async (req, res) => {
  try {
    const conversation = await ChatConversation.findByPk(req.params.id, {
      include: [
        { model: Citizen, attributes: ['id', 'full_name', 'last_name', 'cedula'] },
        { model: ChatMessage, order: [['createdAt', 'ASC']] },
        { model: ChatEscalation }
      ]
    });

    if (!conversation) {
      return res.status(404).json({ error: 'Conversacion no encontrada' });
    }

    res.json({ data: conversation });
  } catch (err) {
    console.error('Error al obtener conversacion:', err);
    res.status(500).json({ error: 'Error al obtener la conversacion' });
  }
});

// GET /conversations/:id/messages - Mensajes de una conversacion con paginacion
router.get('/conversations/:id/messages', authenticate, async (req, res) => {
  try {
    const { page = 1, limit = 50 } = req.query;

    const conversation = await ChatConversation.findByPk(req.params.id);
    if (!conversation) {
      return res.status(404).json({ error: 'Conversacion no encontrada' });
    }

    const { count, rows } = await ChatMessage.findAndCountAll({
      where: { conversation_id: req.params.id },
      ...helpers.paginate({}, { page, limit }),
      order: [['createdAt', 'ASC']]
    });

    res.json({
      data: rows,
      pagination: helpers.buildPaginationMeta(count, page, limit)
    });
  } catch (err) {
    console.error('Error al listar mensajes:', err);
    res.status(500).json({ error: 'Error al obtener los mensajes' });
  }
});

// POST /conversations/:id/escalate - Escalar conversacion a agente humano
router.post('/conversations/:id/escalate', authenticate, async (req, res) => {
  try {
    const conversation = await ChatConversation.findByPk(req.params.id);
    if (!conversation) {
      return res.status(404).json({ error: 'Conversacion no encontrada' });
    }

    const { escalation_reason, confidence_score } = req.body;

    if (!escalation_reason) {
      return res.status(400).json({ error: 'El motivo de escalacion es requerido' });
    }

    const escalation = await ChatEscalation.create({
      conversation_id: conversation.id,
      escalation_reason,
      confidence_score: confidence_score || null
    });

    await conversation.update({ was_escalated: true });

    // Emitir evento por socket para notificar a agentes
    socketService.emitToRole('AGENT', 'chat_escalation', {
      escalation_id: escalation.id,
      conversation_id: conversation.id,
      reason: escalation_reason
    });

    res.status(201).json({
      message: 'Conversacion escalada exitosamente',
      data: escalation
    });
  } catch (err) {
    console.error('Error al escalar conversacion:', err);
    res.status(500).json({ error: 'Error al escalar la conversacion' });
  }
});

// PUT /escalations/:id - Actualizar escalacion (asignar agente, resolver)
router.put('/escalations/:id', authenticate, async (req, res) => {
  try {
    const escalation = await ChatEscalation.findByPk(req.params.id);
    if (!escalation) {
      return res.status(404).json({ error: 'Escalacion no encontrada' });
    }

    const { assigned_agent_id, resolved_by_human, resolution_notes } = req.body;

    const updateData = {};
    if (assigned_agent_id) {
      updateData.assigned_agent_id = assigned_agent_id;
      updateData.agent_assignment_date = new Date();
    }
    if (resolved_by_human !== undefined) {
      updateData.resolved_by_human = resolved_by_human;
      if (resolved_by_human) {
        updateData.resolution_date = new Date();
      }
    }
    if (resolution_notes) {
      updateData.resolution_notes = resolution_notes;
    }

    await escalation.update(updateData);

    res.json({
      message: 'Escalacion actualizada exitosamente',
      data: escalation
    });
  } catch (err) {
    console.error('Error al actualizar escalacion:', err);
    res.status(500).json({ error: 'Error al actualizar la escalacion' });
  }
});

// GET /knowledge-base - Listar entradas de base de conocimiento
router.get('/knowledge-base', authenticate, async (req, res) => {
  try {
    const { page = 1, limit = 20, category, active } = req.query;

    const where = {};
    if (category) where.category = category;
    if (active !== undefined) where.active = active === 'true';

    const { count, rows } = await ChatKnowledgeBase.findAndCountAll({
      where,
      ...helpers.paginate({}, { page, limit }),
      order: [['category', 'ASC'], ['createdAt', 'DESC']]
    });

    res.json({
      data: rows,
      pagination: helpers.buildPaginationMeta(count, page, limit)
    });
  } catch (err) {
    console.error('Error al listar base de conocimiento:', err);
    res.status(500).json({ error: 'Error al obtener la base de conocimiento' });
  }
});

// POST /knowledge-base - Crear entrada en base de conocimiento
router.post('/knowledge-base', authenticate, async (req, res) => {
  try {
    const { category, subcategory, canonical_question, response_template, question_examples, keywords } = req.body;

    if (!category || !canonical_question || !response_template) {
      return res.status(400).json({ error: 'category, canonical_question y response_template son requeridos' });
    }

    const entry = await ChatKnowledgeBase.create({
      category,
      subcategory,
      canonical_question,
      response_template,
      question_examples,
      keywords,
      created_by: req.user.id
    });

    res.status(201).json({
      message: 'Entrada de conocimiento creada exitosamente',
      data: entry
    });
  } catch (err) {
    console.error('Error al crear entrada de conocimiento:', err);
    res.status(500).json({ error: 'Error al crear la entrada de conocimiento' });
  }
});

// PUT /knowledge-base/:id - Actualizar entrada de base de conocimiento
router.put('/knowledge-base/:id', authenticate, async (req, res) => {
  try {
    const entry = await ChatKnowledgeBase.findByPk(req.params.id);
    if (!entry) {
      return res.status(404).json({ error: 'Entrada de conocimiento no encontrada' });
    }

    const { category, subcategory, canonical_question, response_template, question_examples, keywords, active } = req.body;

    await entry.update({
      ...(category && { category }),
      ...(subcategory !== undefined && { subcategory }),
      ...(canonical_question && { canonical_question }),
      ...(response_template && { response_template }),
      ...(question_examples !== undefined && { question_examples }),
      ...(keywords !== undefined && { keywords }),
      ...(active !== undefined && { active }),
      last_review_date: new Date(),
      reviewer_id: req.user.id
    });

    res.json({
      message: 'Entrada de conocimiento actualizada exitosamente',
      data: entry
    });
  } catch (err) {
    console.error('Error al actualizar entrada de conocimiento:', err);
    res.status(500).json({ error: 'Error al actualizar la entrada de conocimiento' });
  }
});

// DELETE /knowledge-base/:id - Eliminar entrada de base de conocimiento
router.delete('/knowledge-base/:id', authenticate, async (req, res) => {
  try {
    const entry = await ChatKnowledgeBase.findByPk(req.params.id);
    if (!entry) {
      return res.status(404).json({ error: 'Entrada de conocimiento no encontrada' });
    }

    await entry.destroy();

    res.json({ message: 'Entrada de conocimiento eliminada exitosamente' });
  } catch (err) {
    console.error('Error al eliminar entrada de conocimiento:', err);
    res.status(500).json({ error: 'Error al eliminar la entrada de conocimiento' });
  }
});

// GET /stats - Estadisticas del chatbot
router.get('/stats', authenticate, async (req, res) => {
  try {
    const { sequelize } = require('../models');
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // Conversaciones hoy
    const conversationsToday = await ChatConversation.count({
      where: { createdAt: { [Op.gte]: today } }
    });

    // Satisfaccion promedio
    const avgSatisfaction = await ChatConversation.findOne({
      attributes: [[sequelize.fn('AVG', sequelize.col('user_satisfaction')), 'avg_satisfaction']],
      where: { user_satisfaction: { [Op.ne]: null } },
      raw: true
    });

    // Tasa de escalacion
    const totalConversations = await ChatConversation.count();
    const escalatedConversations = await ChatConversation.count({
      where: { was_escalated: true }
    });
    const escalationRate = totalConversations > 0
      ? (escalatedConversations / totalConversations * 100).toFixed(2)
      : 0;

    // Mensajes por conversacion promedio
    const avgMessages = await ChatConversation.findOne({
      attributes: [[sequelize.fn('AVG', sequelize.col('message_count')), 'avg_messages']],
      raw: true
    });

    // Top temas
    const topTopics = await ChatConversation.findAll({
      attributes: [
        'main_topic',
        [sequelize.fn('COUNT', sequelize.col('id')), 'total']
      ],
      where: { main_topic: { [Op.ne]: null } },
      group: ['main_topic'],
      order: [[sequelize.fn('COUNT', sequelize.col('id')), 'DESC']],
      limit: 10,
      raw: true
    });

    res.json({
      data: {
        conversations_today: conversationsToday,
        avg_satisfaction: avgSatisfaction ? parseFloat(avgSatisfaction.avg_satisfaction) || 0 : 0,
        escalation_rate: parseFloat(escalationRate),
        total_conversations: totalConversations,
        escalated_conversations: escalatedConversations,
        avg_messages_per_conversation: avgMessages ? parseFloat(avgMessages.avg_messages) || 0 : 0,
        top_topics: topTopics
      }
    });
  } catch (err) {
    console.error('Error al obtener estadisticas del chatbot:', err);
    res.status(500).json({ error: 'Error al obtener las estadisticas del chatbot' });
  }
});

// GET /response-analytics - Rendimiento de plantillas de respuesta
router.get('/response-analytics', authenticate, async (req, res) => {
  try {
    const { page = 1, limit = 20 } = req.query;

    const { count, rows } = await ChatResponseAnalytics.findAndCountAll({
      ...helpers.paginate({}, { page, limit }),
      order: [['times_used', 'DESC']]
    });

    res.json({
      data: rows,
      pagination: helpers.buildPaginationMeta(count, page, limit)
    });
  } catch (err) {
    console.error('Error al obtener analiticas de respuestas:', err);
    res.status(500).json({ error: 'Error al obtener las analiticas de respuestas' });
  }
});

module.exports = router;
