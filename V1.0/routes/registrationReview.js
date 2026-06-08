/**
 * Revision de registros PENDIENTES (los que entraron por imagen de cedula al no estar
 * en el padron). Solo para admins autorizados. Las imagenes de cedula son PII y se
 * sirven via URL prefirmada de corta duracion (nunca publicas).
 */
const express = require('express');
const router = express.Router();
const { Citizen } = require('../models');
const { authenticate } = require('../middleware/auth');
const imageStorage = require('../services/imageStorage');
const { paginate, buildPaginationMeta } = require('../utils/helpers');

function requireAdmin(req, res, next) {
  const role = req.user && req.user.role;
  if (role === 'SUPERADMIN' || role === 'ADMIN') return next();
  return res.status(403).json({ error: 'Requiere rol de administrador' });
}

// GET / - Cola de registros pendientes de revision
router.get('/', authenticate, requireAdmin, async (req, res) => {
  try {
    const { page = 1, limit = 20 } = req.query;
    const { count, rows } = await Citizen.findAndCountAll({
      where: { verification_status: 'pendiente_revision' },
      ...paginate({}, { page, limit }),
      order: [['createdAt', 'DESC']]
    });
    res.json({ data: rows, pagination: buildPaginationMeta(count, page, limit) });
  } catch (err) {
    console.error('Error listando pendientes:', err);
    res.status(500).json({ error: 'Error al obtener pendientes' });
  }
});

// GET /:id/images - URLs prefirmadas (corta duracion) de las fotos de cedula
router.get('/:id/images', authenticate, requireAdmin, async (req, res) => {
  try {
    const c = await Citizen.findByPk(req.params.id, {
      attributes: ['id', 'cedula_front_url', 'cedula_back_url']
    });
    if (!c) return res.status(404).json({ error: 'Registro no encontrado' });
    const [front, back] = await Promise.all([
      imageStorage.getViewUrl(c.cedula_front_url),
      imageStorage.getViewUrl(c.cedula_back_url)
    ]);
    res.json({ front, back });
  } catch (err) {
    console.error('Error obteniendo imagenes:', err);
    res.status(500).json({ error: 'Error al obtener imagenes' });
  }
});

// POST /:id/approve - Aprobar (opcionalmente corrigiendo los datos transcritos por OCR)
router.post('/:id/approve', authenticate, requireAdmin, async (req, res) => {
  try {
    const c = await Citizen.findByPk(req.params.id);
    if (!c) return res.status(404).json({ error: 'Registro no encontrado' });

    const allowed = ['full_name', 'last_name', 'birth_date', 'gender', 'province', 'phone', 'email'];
    const updates = {};
    for (const f of allowed) {
      if (req.body[f] !== undefined) updates[f] = req.body[f];
    }
    updates.verification_status = 'aprobado';
    updates.reviewed_by = req.user.id;
    updates.reviewed_at = new Date();

    await c.update(updates);
    res.json({ message: 'Registro aprobado', data: { id: c.id, verification_status: c.verification_status } });
  } catch (err) {
    console.error('Error aprobando:', err);
    res.status(500).json({ error: 'Error al aprobar el registro' });
  }
});

// POST /:id/reject - Rechazar (desactiva el registro)
router.post('/:id/reject', authenticate, requireAdmin, async (req, res) => {
  try {
    const c = await Citizen.findByPk(req.params.id);
    if (!c) return res.status(404).json({ error: 'Registro no encontrado' });
    await c.update({
      verification_status: 'rechazado',
      active: false,
      reviewed_by: req.user.id,
      reviewed_at: new Date(),
      additional_data: { ...(c.additional_data || {}), reject_reason: req.body.reason || null }
    });
    res.json({ message: 'Registro rechazado', data: { id: c.id } });
  } catch (err) {
    console.error('Error rechazando:', err);
    res.status(500).json({ error: 'Error al rechazar el registro' });
  }
});

module.exports = router;
