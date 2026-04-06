const express = require('express');
const { PadronCollege } = require('../models');

const router = express.Router();

router.get('/:jce_id', async (req, res, next) => {
  try {
    const id = parseInt(req.params.jce_id, 10);
    if (!Number.isFinite(id)) {
      return res.status(422).json({ error: 'INVALID_ID', message: 'jce_id invalido' });
    }
    const college = await PadronCollege.findOne({ where: { jce_id: id, deleted_at: null } });
    if (!college) return res.status(404).json({ error: 'COLLEGE_NOT_FOUND' });
    res.json(college);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
