# padron-sdk

Cliente Node.js + helpers compartidos para el `padron-api`. Es la **única fuente de verdad** del monorepo para:

- Validación de cédula dominicana (Luhn variant)
- Firma HMAC de requests al `padron-api`
- Cliente HTTP server-side al `padron-api`

## Uso (server-side, Node.js)

```js
const { PadronClient, validateCedula } = require('padron-sdk');

// validacion local (no toca la red)
const v = validateCedula('001-0000000-1');
if (!v.valid) throw new Error(v.error);

// cliente HTTP firmado con HMAC
const padron = new PadronClient({
  baseUrl: process.env.PADRON_API_URL,
  apiKey: process.env.PADRON_API_KEY,
  apiSecret: process.env.PADRON_API_SECRET,
});

const citizen = await padron.getCitizen('00100000001');
// { dni, first_name, last_name, birth_date, sex_type, province, municipality, college }

const provinces = await padron.listProvinces();
const municipalities = await padron.listMunicipalitiesByProvince(1);
const colleges = await padron.listCollegesByMunicipality(1);
```

## ⚠️ NO usar en cliente

`PadronClient` requiere `apiSecret`. Nunca lo importes en bundles que corran en browser/móvil — el secret quedaría expuesto. En su lugar, llama al endpoint proxy `/api/padron/*` del backend Algo Diferente.

## Errores tipados

- `InvalidCedulaError` — cédula con formato/checksum inválido (validación local).
- `AuthError` — 401/403 del padron-api (firma o key inválida).
- `RateLimitError` — 429 del padron-api.
- `NotFoundError` — 404.
- `PadronApiError` — otros errores de servidor (incluye `status`).
- `NetworkError` — fallo de red tras agotar reintentos.

## Tests

```bash
npm test
```
