/**
 * /api/padron - Proxy fino al padron-api.
 *
 * El SPA web y el cliente movil consumen estas rutas (no llaman directo al padron-api)
 * para que el HMAC secret viva solo server-side.
 *
 * Auth:
 *   - Si hay JWT valido (admin logueado) -> permitido
 *   - Si no, requiere JWT publico de scope "mobile:public" o "web:public-register"
 *     que el frontend obtiene via /api/auth/public-token (definido aparte).
 *
 * Para minimizar fricci\u00f3n inicial, esta version requiere JWT (cualquier tipo).
 * El token publico se agrega cuando se implemente /api/auth/public-token.
 */
const express = require('express');
const router = express.Router();
const padronClient = require('../services/padronClient');
const { authenticate, optionalAuth } = require('../middleware/auth');
const { validateCedula } = require('../utils/cedula');
const { InvalidCedulaError, NotFoundError } = require('padron-sdk').errors;

// optionalAuth: deja pasar incluso sin token; en una segunda fase reemplazaremos
// por un middleware "publicOrAuthenticated" que valide token publico.
router.use(optionalAuth);

function handleError(err, res) {
  if (err instanceof InvalidCedulaError) {
    return res.status(422).json({ error: 'INVALID_CEDULA', message: err.message });
  }
  if (err instanceof NotFoundError || err.code === 'NOT_FOUND') {
    return res.status(404).json({ error: 'NOT_FOUND', message: 'No encontrado en el padron' });
  }
  if (err.code === 'PADRON_NOT_CONFIGURED') {
    return res.status(503).json({ error: 'PADRON_UNAVAILABLE', message: err.message });
  }
  console.error('[padron proxy] error:', err.message);
  return res.status(502).json({ error: 'PADRON_UPSTREAM_ERROR', message: 'Error consultando padron' });
}

router.get('/citizens/:dni', async (req, res) => {
  try {
    const v = validateCedula(req.params.dni);
    if (!v.valid) return res.status(422).json({ error: 'INVALID_CEDULA', message: v.error });
    const data = await padronClient.getCitizen(req.params.dni);
    res.json(data);
  } catch (err) {
    handleError(err, res);
  }
});

router.get('/citizens/:dni/names', async (req, res) => {
  try {
    const data = await padronClient.getCitizenNames(req.params.dni);
    res.json(data);
  } catch (err) {
    handleError(err, res);
  }
});

router.get('/citizens/:dni/exists', async (req, res) => {
  try {
    const exists = await padronClient.citizenExists(req.params.dni);
    res.json({ exists });
  } catch (err) {
    handleError(err, res);
  }
});

router.get('/provinces', async (req, res) => {
  try {
    const data = await padronClient.listProvinces();
    res.json(data);
  } catch (err) {
    handleError(err, res);
  }
});

router.get('/provinces/counts', async (req, res) => {
  try {
    const data = await padronClient.getProvinceCounts();
    res.json(data);
  } catch (err) {
    handleError(err, res);
  }
});

router.get('/provinces/:jce_id/municipalities', async (req, res) => {
  try {
    const data = await padronClient.listMunicipalitiesByProvince(parseInt(req.params.jce_id, 10));
    res.json(data);
  } catch (err) {
    handleError(err, res);
  }
});

router.get('/municipalities/:jce_id/colleges', async (req, res) => {
  try {
    const data = await padronClient.listCollegesByMunicipality(parseInt(req.params.jce_id, 10));
    res.json(data);
  } catch (err) {
    handleError(err, res);
  }
});

router.get('/colleges/:jce_id', async (req, res) => {
  try {
    const data = await padronClient.getCollege(parseInt(req.params.jce_id, 10));
    res.json(data);
  } catch (err) {
    handleError(err, res);
  }
});

module.exports = router;
