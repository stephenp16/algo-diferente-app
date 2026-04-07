/**
 * Public configuration endpoint - sirve solo valores que pueden vivir en el cliente.
 * NUNCA exponer aqui secrets, JWT_SECRET, DB credentials, etc.
 *
 * Phase 5: GOOGLE_MAPS_API_KEY (la key esta restringida por dominio en GCP Console,
 * asi que es seguro exponerla a clientes legitimos).
 */
const express = require('express');
const router = express.Router();

router.get('/public', (req, res) => {
  res.json({
    google_maps_api_key: process.env.GOOGLE_MAPS_API_KEY || null,
    google_maps_enabled: !!process.env.GOOGLE_MAPS_API_KEY,
    app_name: process.env.APP_NAME || 'Algo Diferente',
    environment: process.env.NODE_ENV || 'development',
    // Phase 4 - feature flags publicos para gating del UI
    kyc_provider: process.env.KYC_PROVIDER || 'none',
    kyc_enabled: process.env.KYC_PROVIDER && process.env.KYC_PROVIDER !== 'none'
  });
});

module.exports = router;
