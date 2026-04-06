const express = require('express');
const { PadronMunicipality, PadronCollege } = require('../models');

const router = express.Router();

router.get('/:jce_id', async (req, res, next) => {
  try {
    const id = parseInt(req.params.jce_id, 10);
    if (!Number.isFinite(id)) {
      return res.status(422).json({ error: 'INVALID_ID', message: 'jce_id invalido' });
    }
    const m = await PadronMunicipality.findOne({
      where: { jce_id: id, deleted_at: null },
      attributes: ['jce_id', 'name', 'province_jce_id', 'parent_municipality_jce_id', 'is_municipal_district'],
    });
    if (!m) return res.status(404).json({ error: 'MUNICIPALITY_NOT_FOUND' });
    res.json(m);
  } catch (err) {
    next(err);
  }
});

router.get('/:jce_id/colleges', async (req, res, next) => {
  try {
    const id = parseInt(req.params.jce_id, 10);
    if (!Number.isFinite(id)) {
      return res.status(422).json({ error: 'INVALID_ID', message: 'jce_id invalido' });
    }
    const colleges = await PadronCollege.findAll({
      where: { municipality_jce_id: id, deleted_at: null },
      attributes: [
        'jce_id',
        'jce_code',
        'jce_description',
        'enclosure_jce_id',
        'enclosure_jce_description',
        'enclosure_jce_address',
        'voters_count',
      ],
      order: [['jce_code', 'ASC']],
    });
    res.json({ data: colleges });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
