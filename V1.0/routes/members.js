/**
 * /api/members - Gestion de afiliados PED.
 *
 * Endpoints publicos (sin JWT, con rate-limit por IP):
 *   POST   /api/members             registrar nuevo afiliado
 *   DELETE /api/members/:dni        baja del afiliado (verificacion por phone)
 *   GET    /api/members/:dni/exists existe el afiliado?
 *
 * Endpoints protegidos (JWT + permission):
 *   GET    /api/members             listar afiliados (paginado, filtros)
 *   GET    /api/members/stats/summary  KPIs
 *   GET    /api/members/:id         detalle por id
 *   PATCH  /api/members/:id/confirm confirmar afiliacion
 *   PATCH  /api/members/:id         actualizar campos editables
 */
const express = require('express');
const router = express.Router();
const { Op } = require('sequelize');
const { Member, Citizen, AdminUser, AuditLog, sequelize } = require('../models');
const { authenticate } = require('../middleware/auth');
const { auditLog } = require('../middleware/audit');
const { validateCedula, normalizeCedula } = require('../utils/cedula');
const padronClient = require('../services/padronClient');
const {
  InvalidCedulaError,
  NotFoundError,
} = require('padron-sdk').errors;

// ============================================================
// PUBLIC ENDPOINTS (rate-limited at app level)
// ============================================================

/**
 * POST /api/members
 * Body: { dni, phone_number, email?, residence_*, terms_ok, privacy_ok,
 *         wants_to_be_delegate?, registered_from_country?, registered_from_platform?,
 *         terms_version?, privacy_version? }
 *
 * Pipeline:
 *   1. Validar cedula con Luhn local
 *   2. Verificar terms_ok && privacy_ok
 *   3. Consultar padron-api para datos del ciudadano
 *   4. Upsert Citizen en DB local (no sobreescribe campos previos llenos)
 *   5. Crear Member (o 409 si ya esta activo)
 *   6. Audit log
 */
router.post('/', async (req, res) => {
  const t = await sequelize.transaction();
  try {
    const body = req.body || {};
    const errors = {};

    // 1) cedula
    const cedulaCheck = validateCedula(body.dni);
    if (!cedulaCheck.valid) {
      errors.dni = [cedulaCheck.error];
    }
    if (!body.phone_number || String(body.phone_number).trim().length < 7) {
      errors.phone_number = ['Telefono requerido'];
    }
    if (!body.terms_ok) {
      errors.terms_ok = ['Debe aceptar los terminos y condiciones'];
    }
    if (!body.privacy_ok) {
      errors.privacy_ok = ['Debe aceptar la politica de privacidad'];
    }

    if (Object.keys(errors).length > 0) {
      await t.rollback();
      return res.status(422).json({ message: 'Datos invalidos', errors });
    }

    const cedula = normalizeCedula(body.dni);

    // 2) padron lookup
    let padronCitizen;
    try {
      padronCitizen = await padronClient.getCitizen(cedula);
    } catch (err) {
      await t.rollback();
      if (err instanceof NotFoundError || err.code === 'NOT_FOUND') {
        return res.status(422).json({
          message: 'Cedula no encontrada en el padron electoral',
          errors: { dni: ['Cedula no esta en el padron'] },
        });
      }
      if (err instanceof InvalidCedulaError) {
        return res.status(422).json({
          message: 'Cedula invalida',
          errors: { dni: [err.message] },
        });
      }
      console.error('[members.create] padron lookup fallo', err.message);
      return res.status(503).json({ message: 'Servicio de padron no disponible' });
    }

    // 3) upsert Citizen (no sobreescribir si ya existe con datos del usuario)
    let citizen = await Citizen.findOne({
      where: { cedula: cedulaCheck.formatted },
      transaction: t,
    });

    if (!citizen) {
      // Buscar tambien por cedula sin guiones por si fue creado asi antes
      citizen = await Citizen.findOne({ where: { cedula }, transaction: t });
    }

    // Phase 7: limpiar redes sociales para que solo entren keys conocidas
    const ALLOWED_SOCIAL = ['facebook', 'instagram', 'tiktok', 'x', 'twitter', 'whatsapp', 'linkedin', 'youtube'];
    const cleanSocial = {};
    if (body.social_media && typeof body.social_media === 'object') {
      for (const k of ALLOWED_SOCIAL) {
        if (body.social_media[k]) cleanSocial[k] = String(body.social_media[k]).slice(0, 256);
      }
    }

    if (!citizen) {
      citizen = await Citizen.create(
        {
          cedula: cedulaCheck.formatted,
          full_name: padronCitizen.first_name || '',
          last_name: padronCitizen.last_name || '',
          email: body.email || null,
          phone: body.phone_number,
          birth_date: padronCitizen.birth_date || null,
          gender: padronCitizen.sex_type || null,
          province: (padronCitizen.province && padronCitizen.province.name) || null,
          full_address: body.residence_address || null,
          registration_source: body.registered_from_platform || 'mobile_app',
          registration_ip: req.ip,
          active: true,
          social_media: cleanSocial,
          additional_data: { padron_synced_at: new Date() },
        },
        { transaction: t }
      );
    } else if (Object.keys(cleanSocial).length) {
      // Merge social media en citizen existente (no sobrescribe valores ya guardados)
      const merged = { ...(citizen.social_media || {}), ...cleanSocial };
      await citizen.update({ social_media: merged }, { transaction: t });
    }

    // 4) crear o reactivar Member
    let member = await Member.findOne({
      where: { citizen_id: citizen.id },
      transaction: t,
    });

    if (member && member.active) {
      await t.rollback();
      return res.status(409).json({
        message: 'Esta cedula ya esta registrada como afiliado activo',
        errors: { dni: ['Ya registrado'] },
      });
    }

    if (member && !member.active) {
      // Reactivar (mantiene historial)
      await member.update(
        {
          active: true,
          unregistered_at: null,
          unregister_reason: null,
          phone_number: body.phone_number,
          email: body.email || member.email,
          residence_country: body.residence_country || null,
          residence_province: body.residence_province || null,
          residence_municipality: body.residence_municipality || null,
          residence_sector: body.residence_sector || null,
          residence_address: body.residence_address || null,
          residence_postal_code: body.residence_postal_code || null,
          wants_to_be_delegate: Boolean(body.wants_to_be_delegate),
          registered_from_country: body.registered_from_country || null,
          registered_from_platform: body.registered_from_platform || 'mobile_app',
          padron_province_jce_id: (padronCitizen.province && padronCitizen.province.jce_id) || null,
          padron_municipality_jce_id:
            (padronCitizen.municipality && padronCitizen.municipality.jce_id) || null,
          padron_college_jce_id: (padronCitizen.college && padronCitizen.college.jce_id) || null,
          terms_accepted_at: new Date(),
          privacy_accepted_at: new Date(),
          terms_version: body.terms_version || null,
          privacy_version: body.privacy_version || null,
          registration_ip: req.ip,
          registration_user_agent: (req.headers['user-agent'] || '').slice(0, 500),
        },
        { transaction: t }
      );
    } else {
      member = await Member.create(
        {
          citizen_id: citizen.id,
          cedula: cedulaCheck.formatted,
          phone_number: body.phone_number,
          email: body.email || null,
          residence_country: body.residence_country || null,
          residence_province: body.residence_province || null,
          residence_municipality: body.residence_municipality || null,
          residence_sector: body.residence_sector || null,
          residence_address: body.residence_address || null,
          residence_postal_code: body.residence_postal_code || null,
          wants_to_be_delegate: Boolean(body.wants_to_be_delegate),
          registered_from_country: body.registered_from_country || null,
          registered_from_platform: body.registered_from_platform || 'mobile_app',
          padron_province_jce_id: (padronCitizen.province && padronCitizen.province.jce_id) || null,
          padron_municipality_jce_id:
            (padronCitizen.municipality && padronCitizen.municipality.jce_id) || null,
          padron_college_jce_id: (padronCitizen.college && padronCitizen.college.jce_id) || null,
          terms_accepted_at: new Date(),
          privacy_accepted_at: new Date(),
          terms_version: body.terms_version || null,
          privacy_version: body.privacy_version || null,
          registration_ip: req.ip,
          registration_user_agent: (req.headers['user-agent'] || '').slice(0, 500),
          active: true,
        },
        { transaction: t }
      );
    }

    // Audit log manual (no usamos middleware aqui porque queremos transaction)
    await AuditLog.create(
      {
        action: 'member.register',
        entity_type: 'members',
        entity_id: member.id,
        user_id: null,
        data_after: {
          member_id: member.id,
          citizen_id: citizen.id,
          cedula_masked: cedulaCheck.formatted.slice(0, 4) + '***' + cedulaCheck.formatted.slice(-2),
          platform: member.registered_from_platform,
        },
        ip_origin: req.ip,
        user_agent: req.headers['user-agent'],
      },
      { transaction: t }
    );

    await t.commit();

    return res.status(201).json({
      message: 'Afiliacion exitosa',
      member_id: member.id,
      citizen_id: citizen.id,
      first_name: padronCitizen.first_name,
      last_name: padronCitizen.last_name,
    });
  } catch (err) {
    await t.rollback();
    console.error('[members.create] error', err);
    return res.status(500).json({ message: 'Error al registrar afiliado' });
  }
});

/**
 * DELETE /api/members/:dni
 * Body: { phone_number, reason? }
 * Soft delete del Member. Citizen no se borra (la persona puede tener otros datos).
 */
router.delete('/:dni', async (req, res) => {
  try {
    const cedulaCheck = validateCedula(req.params.dni);
    if (!cedulaCheck.valid) {
      return res.status(422).json({ message: 'Cedula invalida', errors: { dni: [cedulaCheck.error] } });
    }
    const phoneNumber = (req.body && req.body.phone_number) || '';
    if (!phoneNumber) {
      return res
        .status(422)
        .json({ message: 'Telefono requerido para verificacion', errors: { phone_number: ['Requerido'] } });
    }

    const member = await Member.findOne({ where: { cedula: cedulaCheck.formatted } });
    if (!member || !member.active) {
      return res.status(404).json({ message: 'No esta registrado como afiliado' });
    }

    if (member.phone_number !== phoneNumber) {
      return res.status(403).json({ message: 'Telefono no coincide con el registrado' });
    }

    await member.update({
      active: false,
      unregistered_at: new Date(),
      unregister_reason: (req.body && req.body.reason) || null,
    });

    await AuditLog.create({
      action: 'member.unregister',
      entity_type: 'members',
      entity_id: member.id,
      user_id: null,
      data_after: {
        member_id: member.id,
        cedula_masked: cedulaCheck.formatted.slice(0, 4) + '***' + cedulaCheck.formatted.slice(-2),
      },
      ip_origin: req.ip,
      user_agent: req.headers['user-agent'],
    });

    return res.json({ message: 'Afiliacion cancelada' });
  } catch (err) {
    console.error('[members.unregister] error', err);
    return res.status(500).json({ message: 'Error al cancelar afiliacion' });
  }
});

/**
 * GET /api/members/:dni/exists
 * Publico, devuelve { exists, active }
 */
router.get('/:dni/exists', async (req, res) => {
  try {
    const cedulaCheck = validateCedula(req.params.dni);
    if (!cedulaCheck.valid) {
      return res.status(422).json({ message: 'Cedula invalida' });
    }
    const member = await Member.findOne({
      where: { cedula: cedulaCheck.formatted },
      attributes: ['id', 'active'],
    });
    return res.json({
      exists: Boolean(member),
      active: member ? member.active : false,
    });
  } catch (err) {
    console.error('[members.exists] error', err);
    return res.status(500).json({ message: 'Error' });
  }
});

// ============================================================
// PROTECTED ENDPOINTS (require JWT)
// ============================================================
const protectedRouter = express.Router();
protectedRouter.use(authenticate);

// GET /api/members/stats/summary
protectedRouter.get('/stats/summary', async (req, res) => {
  try {
    const total = await Member.count();
    const active = await Member.count({ where: { active: true } });
    const delegates = await Member.count({ where: { active: true, wants_to_be_delegate: true } });
    const confirmed = await Member.count({ where: { active: true, is_confirmed: true } });

    const byProvinceId = await Member.findAll({
      attributes: [
        'padron_province_jce_id',
        [sequelize.fn('COUNT', sequelize.col('id')), 'count'],
      ],
      where: { active: true },
      group: ['padron_province_jce_id'],
      order: [[sequelize.literal('count'), 'DESC']],
      raw: true,
    });

    const byMonth = await Member.findAll({
      attributes: [
        [sequelize.fn('DATE_FORMAT', sequelize.col('created_at'), '%Y-%m'), 'month'],
        [sequelize.fn('COUNT', sequelize.col('id')), 'count'],
      ],
      where: { active: true },
      group: [sequelize.fn('DATE_FORMAT', sequelize.col('created_at'), '%Y-%m')],
      order: [[sequelize.literal('month'), 'DESC']],
      limit: 12,
      raw: true,
    });

    res.json({ total, active, delegates, confirmed, byProvinceId, byMonth });
  } catch (err) {
    console.error('[members.stats] error', err);
    res.status(500).json({ error: 'Error obteniendo estadisticas' });
  }
});

// GET /api/members - paginado, filtros
protectedRouter.get('/', async (req, res) => {
  try {
    const page = parseInt(req.query.page, 10) || 1;
    const limit = Math.min(parseInt(req.query.limit, 10) || 25, 200);
    const offset = (page - 1) * limit;

    const where = {};
    if (req.query.active !== undefined) where.active = req.query.active === 'true';
    if (req.query.delegate !== undefined)
      where.wants_to_be_delegate = req.query.delegate === 'true';
    if (req.query.confirmed !== undefined) where.is_confirmed = req.query.confirmed === 'true';
    if (req.query.province_id) where.padron_province_jce_id = parseInt(req.query.province_id, 10);
    if (req.query.college_id) where.padron_college_jce_id = parseInt(req.query.college_id, 10);
    if (req.query.q) {
      where.cedula = { [Op.like]: `%${req.query.q}%` };
    }

    const { count, rows } = await Member.findAndCountAll({
      where,
      include: [{ model: Citizen, as: 'citizen', attributes: ['id', 'full_name', 'last_name', 'email'] }],
      limit,
      offset,
      order: [['created_at', 'DESC']],
    });

    res.json({
      data: rows,
      pagination: {
        page,
        limit,
        total: count,
        pages: Math.ceil(count / limit),
      },
    });
  } catch (err) {
    console.error('[members.list] error', err);
    res.status(500).json({ error: 'Error listando afiliados' });
  }
});

// GET /api/members/:id - detalle
protectedRouter.get('/:id', async (req, res) => {
  try {
    const member = await Member.findByPk(req.params.id, {
      include: [{ model: Citizen, as: 'citizen' }],
    });
    if (!member) return res.status(404).json({ error: 'No encontrado' });
    res.json(member);
  } catch (err) {
    res.status(500).json({ error: 'Error' });
  }
});

// PATCH /api/members/:id/confirm
protectedRouter.patch('/:id/confirm', auditLog('member.confirm'), async (req, res) => {
  try {
    const member = await Member.findByPk(req.params.id);
    if (!member) return res.status(404).json({ error: 'No encontrado' });
    await member.update({
      is_confirmed: true,
      confirmed_at: new Date(),
      confirmed_by_user_id: req.user.id,
    });
    res.json(member);
  } catch (err) {
    res.status(500).json({ error: 'Error al confirmar' });
  }
});

// Montar las protegidas
router.use('/', protectedRouter);

module.exports = router;
