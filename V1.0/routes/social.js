const express = require('express');
const router = express.Router();
const { Op } = require('sequelize');
const { SocialShare, SocialShareTracking, SocialInfluencer, ReferralReward, Citizen } = require('../models');
const { authenticate } = require('../middleware/auth');
const helpers = require('../utils/helpers');

// GET /shares - Listar compartidos con paginacion y filtros
router.get('/shares', authenticate, async (req, res) => {
  try {
    const { page = 1, limit = 20, platform, content_type } = req.query;

    const where = {};
    if (platform) where.platform = platform;
    if (content_type) where.content_type = content_type;

    const { count, rows } = await SocialShare.findAndCountAll({
      where,
      ...helpers.paginate({}, { page, limit }),
      include: [{ model: Citizen, attributes: ['id', 'full_name', 'last_name', 'cedula'] }],
      order: [['share_date', 'DESC']]
    });

    res.json({
      data: rows,
      pagination: helpers.buildPaginationMeta(count, page, limit)
    });
  } catch (err) {
    console.error('Error al listar compartidos:', err);
    res.status(500).json({ error: 'Error al obtener los compartidos sociales' });
  }
});

// POST /shares - Crear compartido social
router.post('/shares', authenticate, async (req, res) => {
  try {
    const { content_type, content_id, platform, share_url } = req.body;

    if (!content_type || !content_id || !platform || !share_url) {
      return res.status(400).json({ error: 'content_type, content_id, platform y share_url son requeridos' });
    }

    const share_code = helpers.generateShareCode();

    const share = await SocialShare.create({
      content_type,
      content_id,
      user_id: req.user.id,
      platform,
      share_url,
      share_code
    });

    // Actualizar o crear registro de influencer
    const [influencer] = await SocialInfluencer.findOrCreate({
      where: { citizen_id: req.user.id },
      defaults: { citizen_id: req.user.id, total_shares: 0 }
    });

    await influencer.update({
      total_shares: influencer.total_shares + 1
    });

    res.status(201).json({
      message: 'Compartido creado exitosamente',
      data: share
    });
  } catch (err) {
    console.error('Error al crear compartido:', err);
    res.status(500).json({ error: 'Error al crear el compartido social' });
  }
});

// GET /shares/:code/track - PUBLICO. Rastrear clic en enlace compartido
router.get('/shares/:code/track', async (req, res) => {
  try {
    const share = await SocialShare.findOne({
      where: { share_code: req.params.code }
    });

    if (!share) {
      return res.status(404).json({ error: 'Enlace compartido no encontrado' });
    }

    await SocialShareTracking.create({
      share_id: share.id,
      click_ip: req.ip,
      click_user_agent: req.headers['user-agent'],
      click_timestamp: new Date()
    });

    if (share.share_url) {
      return res.redirect(share.share_url);
    }

    res.json({
      message: 'Clic registrado exitosamente',
      data: { share_code: share.share_code, content_type: share.content_type, content_id: share.content_id }
    });
  } catch (err) {
    console.error('Error al rastrear clic:', err);
    res.status(500).json({ error: 'Error al registrar el clic' });
  }
});

// GET /influencers - Listar influencers por puntuacion
router.get('/influencers', authenticate, async (req, res) => {
  try {
    const { page = 1, limit = 20 } = req.query;

    const { count, rows } = await SocialInfluencer.findAndCountAll({
      ...helpers.paginate({}, { page, limit }),
      include: [{ model: Citizen, attributes: ['id', 'full_name', 'last_name', 'cedula'] }],
      order: [['influencer_score', 'DESC']]
    });

    res.json({
      data: rows,
      pagination: helpers.buildPaginationMeta(count, page, limit)
    });
  } catch (err) {
    console.error('Error al listar influencers:', err);
    res.status(500).json({ error: 'Error al obtener los influencers' });
  }
});

// GET /influencers/:id - Detalle de influencer con compartidos y conversiones
router.get('/influencers/:id', authenticate, async (req, res) => {
  try {
    const influencer = await SocialInfluencer.findByPk(req.params.id, {
      include: [
        {
          model: Citizen,
          attributes: ['id', 'full_name', 'last_name', 'cedula'],
          include: [{
            model: SocialShare,
            include: [{ model: SocialShareTracking }]
          }]
        }
      ]
    });

    if (!influencer) {
      return res.status(404).json({ error: 'Influencer no encontrado' });
    }

    res.json({ data: influencer });
  } catch (err) {
    console.error('Error al obtener influencer:', err);
    res.status(500).json({ error: 'Error al obtener el detalle del influencer' });
  }
});

// GET /referrals - Listar recompensas por referidos
router.get('/referrals', authenticate, async (req, res) => {
  try {
    const { page = 1, limit = 20 } = req.query;

    const { count, rows } = await ReferralReward.findAndCountAll({
      ...helpers.paginate({}, { page, limit }),
      include: [
        { model: Citizen, as: 'referrer', attributes: ['id', 'full_name', 'last_name', 'cedula'] },
        { model: Citizen, as: 'referred', attributes: ['id', 'full_name', 'last_name', 'cedula'] }
      ],
      order: [['createdAt', 'DESC']]
    });

    res.json({
      data: rows,
      pagination: helpers.buildPaginationMeta(count, page, limit)
    });
  } catch (err) {
    console.error('Error al listar referidos:', err);
    res.status(500).json({ error: 'Error al obtener las recompensas por referidos' });
  }
});

// POST /referrals - Crear recompensa por referido
router.post('/referrals', authenticate, async (req, res) => {
  try {
    const { referrer_id, referred_id, reward_type, amount, description } = req.body;

    if (!referrer_id || !referred_id) {
      return res.status(400).json({ error: 'referrer_id y referred_id son requeridos' });
    }

    const existing = await ReferralReward.findOne({
      where: { referrer_id, referred_id }
    });

    if (existing) {
      return res.status(409).json({ error: 'Ya existe una recompensa para este par de referido/referente' });
    }

    const reward = await ReferralReward.create({
      referrer_id,
      referred_id,
      reward_type,
      amount,
      description
    });

    res.status(201).json({
      message: 'Recompensa por referido creada exitosamente',
      data: reward
    });
  } catch (err) {
    console.error('Error al crear referido:', err);
    res.status(500).json({ error: 'Error al crear la recompensa por referido' });
  }
});

// PUT /referrals/:id - Actualizar estado de referido
router.put('/referrals/:id', authenticate, async (req, res) => {
  try {
    const reward = await ReferralReward.findByPk(req.params.id);

    if (!reward) {
      return res.status(404).json({ error: 'Recompensa por referido no encontrada' });
    }

    const { status, amount, completion_date } = req.body;

    await reward.update({
      ...(status && { status }),
      ...(amount !== undefined && { amount }),
      ...(completion_date && { completion_date })
    });

    res.json({
      message: 'Recompensa actualizada exitosamente',
      data: reward
    });
  } catch (err) {
    console.error('Error al actualizar referido:', err);
    res.status(500).json({ error: 'Error al actualizar la recompensa' });
  }
});

// GET /stats - Estadisticas sociales
router.get('/stats', authenticate, async (req, res) => {
  try {
    const { sequelize } = require('../models');

    // Total compartidos por plataforma
    const sharesByPlatform = await SocialShare.findAll({
      attributes: [
        'platform',
        [sequelize.fn('COUNT', sequelize.col('id')), 'total']
      ],
      group: ['platform'],
      raw: true
    });

    // Top influencers
    const topInfluencers = await SocialInfluencer.findAll({
      limit: 10,
      order: [['influencer_score', 'DESC']],
      include: [{ model: Citizen, attributes: ['id', 'full_name', 'last_name', 'cedula'] }]
    });

    // Tasa de conversion
    const totalShares = await SocialShare.count();
    const totalConversions = await SocialShareTracking.count({
      where: { conversion_type: { [Op.ne]: null } }
    });
    const conversionRate = totalShares > 0 ? (totalConversions / totalShares * 100).toFixed(2) : 0;

    // Recompensas por referidos
    const referralStats = await ReferralReward.findAll({
      attributes: [
        'status',
        [sequelize.fn('COUNT', sequelize.col('id')), 'total'],
        [sequelize.fn('SUM', sequelize.col('amount')), 'total_amount']
      ],
      group: ['status'],
      raw: true
    });

    res.json({
      data: {
        shares_by_platform: sharesByPlatform,
        top_influencers: topInfluencers,
        conversion_rate: parseFloat(conversionRate),
        total_shares: totalShares,
        total_conversions: totalConversions,
        referral_rewards: referralStats
      }
    });
  } catch (err) {
    console.error('Error al obtener estadisticas sociales:', err);
    res.status(500).json({ error: 'Error al obtener las estadisticas sociales' });
  }
});

module.exports = router;
