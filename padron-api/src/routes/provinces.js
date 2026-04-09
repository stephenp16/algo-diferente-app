const express = require('express');
const { fn, col } = require('sequelize');
const { PadronProvince, PadronMunicipality, PadronCitizen } = require('../models');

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

// GET /counts - cantidad de ciudadanos del padron agrupada por provincia.
// Cachea en memoria por 1 hora (el padron es estatico entre corridas de ETL).
let _countsCache = null;
let _countsCacheAt = 0;
const COUNTS_TTL_MS = 60 * 60 * 1000;
router.get('/counts', async (req, res, next) => {
  try {
    if (_countsCache && Date.now() - _countsCacheAt < COUNTS_TTL_MS) {
      return res.json({ data: _countsCache, cached: true });
    }
    const rows = await PadronCitizen.findAll({
      attributes: [
        'province_jce_id',
        [fn('COUNT', col('dni')), 'citizen_count'],
      ],
      where: { deleted_at: null },
      group: ['province_jce_id'],
      raw: true,
    });
    const provinces = await PadronProvince.findAll({
      where: { deleted_at: null },
      attributes: ['jce_id', 'name'],
      raw: true,
    });
    const nameMap = {};
    provinces.forEach(p => { nameMap[p.jce_id] = p.name; });
    const data = rows
      .map(r => ({
        jce_id: r.province_jce_id,
        name: nameMap[r.province_jce_id] || null,
        citizen_count: parseInt(r.citizen_count, 10) || 0,
      }))
      .filter(x => x.name)
      .sort((a, b) => b.citizen_count - a.citizen_count);
    _countsCache = data;
    _countsCacheAt = Date.now();
    res.json({ data, cached: false });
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
