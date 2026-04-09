/**
 * Singleton del PadronClient para V1.0.
 *
 * Lee credenciales del .env. Si PADRON_API_URL no esta definido, expone un cliente "stub"
 * que devuelve errores claros pero permite que la app arranque (util en dev sin padron-api).
 */
const { PadronClient } = require('padron-sdk');

const PADRON_API_URL = process.env.PADRON_API_URL;
const PADRON_API_KEY = process.env.PADRON_API_KEY;
const PADRON_API_SECRET = process.env.PADRON_API_SECRET;

let client;

if (PADRON_API_URL && PADRON_API_KEY && PADRON_API_SECRET) {
  client = new PadronClient({
    baseUrl: PADRON_API_URL,
    apiKey: PADRON_API_KEY,
    apiSecret: PADRON_API_SECRET,
    timeout: parseInt(process.env.PADRON_API_TIMEOUT_MS, 10) || 5000,
  });
} else {
  console.warn(
    '[padronClient] PADRON_API_URL/KEY/SECRET no definidos. Usando stub. ' +
      'Las consultas al padron fallaran hasta configurar el .env.'
  );
  // Stub que falla con un error claro en cada llamada.
  const notConfigured = () => {
    const err = new Error(
      'padron-api no esta configurado. Definir PADRON_API_URL, PADRON_API_KEY, PADRON_API_SECRET en .env'
    );
    err.code = 'PADRON_NOT_CONFIGURED';
    throw err;
  };
  client = {
    getCitizen: notConfigured,
    getCitizenNames: notConfigured,
    citizenExists: notConfigured,
    listProvinces: notConfigured,
    getProvinceCounts: notConfigured,
    listMunicipalitiesByProvince: notConfigured,
    listCollegesByMunicipality: notConfigured,
    getCollege: notConfigured,
    health: () => Promise.resolve({ status: 'stub' }),
  };
}

module.exports = client;
