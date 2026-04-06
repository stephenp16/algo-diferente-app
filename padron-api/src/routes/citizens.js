/**
 * Endpoints de consulta del padron por cedula.
 * Todos read-only.
 */
const express = require('express');
const { Op } = require('sequelize');
const { PadronCitizen, PadronProvince, PadronMunicipality, PadronCollege } = require('../models');
const { validateCedula, normalizeCedula } = require('padron-sdk').cedula;

const router = express.Router();

function notFound(res) {
  res.locals.errorCode = 'CITIZEN_NOT_FOUND';
  return res.status(404).json({ error: 'CITIZEN_NOT_FOUND', message: 'Cedula no encontrada en el padron' });
}

function badCedula(res, error) {
  res.locals.errorCode = 'INVALID_CEDULA';
  return res.status(422).json({ error: 'INVALID_CEDULA', message: error });
}

router.get('/:dni', async (req, res, next) => {
  try {
    const v = validateCedula(req.params.dni);
    if (!v.valid) return badCedula(res, v.error);
    const dni = normalizeCedula(req.params.dni);

    const citizen = await PadronCitizen.findOne({
      where: { dni, deleted_at: null },
      include: [
        { model: PadronProvince, as: 'province' },
        { model: PadronMunicipality, as: 'municipality' },
        { model: PadronCollege, as: 'college' },
      ],
    });

    if (!citizen) return notFound(res);
    return res.json(citizen.toPublicJSON());
  } catch (err) {
    next(err);
  }
});

router.get('/:dni/names', async (req, res, next) => {
  try {
    const v = validateCedula(req.params.dni);
    if (!v.valid) return badCedula(res, v.error);
    const dni = normalizeCedula(req.params.dni);

    const citizen = await PadronCitizen.findOne({
      where: { dni, deleted_at: null },
      attributes: ['dni', 'names', 'surname1', 'surname2'],
    });

    if (!citizen) return notFound(res);
    return res.json({
      dni: citizen.dni,
      first_name: citizen.getFirstName(),
      last_name: citizen.getLastName(),
    });
  } catch (err) {
    next(err);
  }
});

router.get('/:dni/exists', async (req, res, next) => {
  try {
    const v = validateCedula(req.params.dni);
    if (!v.valid) return badCedula(res, v.error);
    const dni = normalizeCedula(req.params.dni);

    const exists = await PadronCitizen.count({ where: { dni, deleted_at: null } });
    return res.json({ exists: exists > 0 });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
