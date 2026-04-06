const express = require('express');
const { PadronProvince, PadronMunicipality } = require('../models');

const router = express.Router();

router.get('/', async (req, res, next) => {
  try {
    const provinces = await PadronProvince.findAll({
      where: { deleted_at: null },
      attributes: ['jce_id', 'name'],
      order: [['name', 'ASC']],
    });
    res.json({ data: provinces });
  } catch (err) {
    next(err);
  }
});

router.get('/:jce_id/municipalities', async (req, res, next) => {
  try {
    const provinceId = parseInt(req.params.jce_id, 10);
    if (!Number.isFinite(provinceId)) {
      return res.status(422).json({ error: 'INVALID_ID', message: 'jce_id invalido' });
    }
    const municipalities = await PadronMunicipality.findAll({
      where: { province_jce_id: provinceId, deleted_at: null },
      attributes: ['jce_id', 'name', 'parent_municipality_jce_id', 'is_municipal_district'],
      order: [['name', 'ASC']],
    });
    res.json({ data: municipalities });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
