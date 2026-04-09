/**
 * Bulk import de ciudadanos del padron electoral para Provincia Santo Domingo,
 * Municipio SANTO DOMINGO OESTE (jce_id 32/224).
 *
 * Source:  Postgres padron-api (padron_citizens)
 * Target:  MySQL backend (citizens) - tabla ya existe
 *
 * Comportamiento:
 *   - Por cada fila del padron, hace upsert por cedula: si ya existe, NO sobrescribe;
 *     si no existe, crea con los campos del padron y telefono/email vacios.
 *   - Completitud se calcula automaticamente via el hook beforeSave del modelo.
 *   - Batch size configurable via BATCH_SIZE (default 500).
 *   - Reanudable: al re-ejecutar, salta los que ya estan cargados por cedula.
 *
 * Env vars requeridas:
 *   - PADRON_DB_URL           Postgres connection string al padron-api DB
 *   - MYSQL_URL               MySQL connection string del backend Algo Diferente
 *   - PROVINCE_JCE_ID         (default 32 = Santo Domingo)
 *   - MUNICIPALITY_JCE_ID     (default 224 = Santo Domingo Oeste)
 *   - BATCH_SIZE              (default 500)
 *   - LIMIT                   (opcional, para pruebas - ej. 1000)
 *
 * Uso local:
 *   PADRON_DB_URL=postgresql://... MYSQL_URL=mysql://... node scripts/import-padron-sd-oeste.js
 */

const { Client: PgClient } = require('pg');
const mysql = require('mysql2/promise');
const crypto = require('crypto');

const PROVINCE_JCE_ID = parseInt(process.env.PROVINCE_JCE_ID || '32', 10);
const MUNICIPALITY_JCE_ID = parseInt(process.env.MUNICIPALITY_JCE_ID || '224', 10);
const BATCH_SIZE = parseInt(process.env.BATCH_SIZE || '500', 10);
const LIMIT = process.env.LIMIT ? parseInt(process.env.LIMIT, 10) : null;

// Mismo conjunto de campos que el modelo Citizen
const COMPLETENESS_FIELDS = [
  'cedula', 'full_name', 'last_name', 'birth_date', 'gender',
  'province', 'phone', 'email', 'full_address'
];

function computePercent(row) {
  let filled = 0;
  for (const f of COMPLETENESS_FIELDS) {
    const v = row[f];
    if (v !== null && v !== undefined && String(v).trim() !== '') filled++;
  }
  return Math.round((filled / COMPLETENESS_FIELDS.length) * 100);
}

function uuid() {
  return crypto.randomUUID();
}

function mapSex(s) {
  if (s === 'male' || s === 'M') return 'M';
  if (s === 'female' || s === 'F') return 'F';
  return null;
}

function formatCedula(dni) {
  if (!dni) return null;
  const clean = String(dni).replace(/\D/g, '');
  if (clean.length !== 11) return null;
  return `${clean.slice(0, 3)}-${clean.slice(3, 10)}-${clean.slice(10)}`;
}

async function main() {
  if (!process.env.PADRON_DB_URL) throw new Error('PADRON_DB_URL requerido');
  if (!process.env.MYSQL_URL) throw new Error('MYSQL_URL requerido');

  console.log(`[import] Iniciando bulk load`);
  console.log(`[import] Province: ${PROVINCE_JCE_ID}, Municipality: ${MUNICIPALITY_JCE_ID}`);
  console.log(`[import] Batch size: ${BATCH_SIZE}${LIMIT ? `, Limit: ${LIMIT}` : ''}`);

  const pg = new PgClient({
    connectionString: process.env.PADRON_DB_URL,
    ssl: { rejectUnauthorized: false }
  });
  await pg.connect();

  const mysqlConn = await mysql.createConnection(process.env.MYSQL_URL);
  console.log('[import] Conectado a Postgres + MySQL');

  // Obtener nombre de provincia + municipio (para poblar strings en citizens)
  const provResult = await pg.query('SELECT name FROM padron_provinces WHERE jce_id = $1', [PROVINCE_JCE_ID]);
  const muniResult = await pg.query('SELECT name FROM padron_municipalities WHERE jce_id = $1', [MUNICIPALITY_JCE_ID]);
  const provinceName = provResult.rows[0]?.name || null;
  const municipalityName = muniResult.rows[0]?.name || null;
  if (!provinceName || !municipalityName) {
    throw new Error(`No se pudo resolver provincia/municipio: ${provinceName}/${municipalityName}`);
  }
  console.log(`[import] Provincia: ${provinceName}, Municipio: ${municipalityName}`);

  // Total de filas a procesar
  const countResult = await pg.query(
    'SELECT COUNT(*) FROM padron_citizens WHERE province_jce_id = $1 AND municipality_jce_id = $2',
    [PROVINCE_JCE_ID, MUNICIPALITY_JCE_ID]
  );
  const total = Math.min(parseInt(countResult.rows[0].count, 10), LIMIT || Infinity);
  console.log(`[import] Total a importar: ${total}`);

  let offset = 0;
  let imported = 0;
  let skipped = 0;
  let errors = 0;
  const t0 = Date.now();

  while (offset < total) {
    const batchLimit = Math.min(BATCH_SIZE, total - offset);
    const { rows } = await pg.query(
      `SELECT dni, names, surname1, surname2, sex_type, birth_date
       FROM padron_citizens
       WHERE province_jce_id = $1 AND municipality_jce_id = $2
       ORDER BY dni
       OFFSET $3 LIMIT $4`,
      [PROVINCE_JCE_ID, MUNICIPALITY_JCE_ID, offset, batchLimit]
    );

    if (rows.length === 0) break;

    // Construir filas para MySQL bulk insert
    const values = [];
    const placeholders = [];
    for (const r of rows) {
      const cedula = formatCedula(r.dni);
      if (!cedula) { skipped++; continue; }

      const full_name = (r.names || '').trim();
      const last_name = [r.surname1, r.surname2].filter(Boolean).join(' ').trim() || '-';
      if (!full_name) { skipped++; continue; }

      const birth_date = r.birth_date ? new Date(r.birth_date).toISOString().slice(0, 10) : null;
      const gender = mapSex(r.sex_type);

      const row = {
        id: uuid(),
        cedula,
        full_name,
        last_name,
        email: null,
        phone: null,
        birth_date,
        gender,
        province: provinceName,
        administrative_zone: municipalityName,
        neighborhood: null,
        full_address: null,
        additional_data: JSON.stringify({ padron_sync: true, padron_dni: r.dni }),
        social_media: JSON.stringify({}),
        biometric_status: 'NONE',
        registration_source: 'bulk_padron_import',
        registration_ip: null,
        device_hash: null,
        active: 1,
        data_consent: 0
      };
      row.completeness_percent = computePercent(row);
      row.completion_status = row.completeness_percent === 100 ? 'COMPLETE' : 'PENDING';

      values.push(
        row.id, row.cedula, row.full_name, row.last_name, row.email, row.phone,
        row.birth_date, row.gender, row.province, row.administrative_zone, row.neighborhood,
        row.full_address, row.additional_data, row.social_media, row.biometric_status,
        row.registration_source, row.registration_ip, row.device_hash, row.active,
        row.data_consent, row.completeness_percent, row.completion_status
      );
      placeholders.push('(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,NOW(),NOW())');
    }

    if (placeholders.length > 0) {
      const sql = `
        INSERT IGNORE INTO citizens (
          id, cedula, full_name, last_name, email, phone,
          birth_date, gender, province, administrative_zone, neighborhood,
          full_address, additional_data, social_media, biometric_status,
          registration_source, registration_ip, device_hash, active,
          data_consent, completeness_percent, completion_status, created_at, updated_at
        ) VALUES ${placeholders.join(',')}
      `;
      try {
        const [result] = await mysqlConn.query(sql, values);
        imported += result.affectedRows || 0;
      } catch (e) {
        console.error(`[import] Error en batch offset=${offset}:`, e.message);
        errors++;
      }
    }

    offset += rows.length;
    const pct = ((offset / total) * 100).toFixed(1);
    const elapsed = ((Date.now() - t0) / 1000).toFixed(0);
    const rate = (offset / (elapsed || 1)).toFixed(0);
    const eta = offset > 0 ? (((total - offset) / offset) * (Date.now() - t0) / 1000 / 60).toFixed(1) : '-';
    process.stdout.write(`\r[import] ${offset}/${total} (${pct}%) imported=${imported} skipped=${skipped} errors=${errors} ${rate}/s ETA=${eta}min  `);
  }

  console.log('\n[import] Completado');
  console.log(`[import] Total: ${total}`);
  console.log(`[import] Imported: ${imported}`);
  console.log(`[import] Skipped (duplicados o datos invalidos): ${total - imported - errors}`);
  console.log(`[import] Errors: ${errors}`);
  console.log(`[import] Tiempo: ${((Date.now() - t0) / 1000 / 60).toFixed(2)} min`);

  await pg.end();
  await mysqlConn.end();
}

main().catch((e) => {
  console.error('[import] Fatal:', e.message);
  console.error(e.stack);
  process.exit(1);
});
