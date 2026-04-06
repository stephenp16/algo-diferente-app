/**
 * ETL: importa el dump MySQL del padron directamente a Postgres SIN restaurar a MySQL.
 *
 * Estrategia: stream readline del archivo .sql, parsear las lineas
 * `INSERT INTO \`<table>\` VALUES (...),(...),...;` con un parser de estado simple
 * que respeta strings con escapes de mysqldump (\', \\, \n, \r, \0, etc), mapea
 * tuples al schema Postgres y hace bulkCreate UPSERT en batches.
 *
 * Uso:
 *   PADRON_DB_HOST=... PADRON_DB_PORT=... PADRON_DB_NAME=... \
 *   PADRON_DB_USER=... PADRON_DB_PASSWORD=... \
 *   node src/etl/import-from-dump-stream.js /ruta/al/dump.sql
 *
 * Soporta resume con --skip-table=padron_citizens (util si crashea a la mitad).
 */

require('dotenv').config();

const fs = require('fs');
const readline = require('readline');
const path = require('path');
const crypto = require('crypto');

const logger = require('../utils/logger');
const models = require('../models');

// ---------- Mapeo de tablas dump -> modelos Postgres ----------

const TABLE_MAP = {
  padron_provinces: {
    targetModel: 'PadronProvince',
    pk: 'jce_id',
    // orden EXACTO de columnas en el dump (CREATE TABLE)
    sourceColumns: ['jce_id', 'name', 'RegID', 'country_name'],
    map: (r) => ({
      jce_id: parseInt(r.jce_id, 10),
      name: r.name,
      reg_id: r.RegID || null,
    }),
  },
  padron_municipalities: {
    targetModel: 'PadronMunicipality',
    pk: 'jce_id',
    sourceColumns: ['jce_id', 'name', 'municipality_parent_jce_id', 'province_jce_id', 'is_municipal_district', 'RegID'],
    map: (r) => ({
      jce_id: parseInt(r.jce_id, 10),
      name: r.name,
      province_jce_id: parseInt(r.province_jce_id, 10),
      parent_municipality_jce_id: r.municipality_parent_jce_id !== null ? parseInt(r.municipality_parent_jce_id, 10) : null,
      is_municipal_district: r.is_municipal_district === '1' || r.is_municipal_district === 1,
      reg_id: r.RegID || null,
    }),
  },
  padron_colleges: {
    targetModel: 'PadronCollege',
    pk: 'jce_id',
    sourceColumns: [
      'jce_id', 'jce_code', 'jce_description',
      'enclosure_jce_id', 'enclosure_jce_code', 'enclosure_jce_description', 'enclosure_jce_address',
      'circunscription_jce_id', 'circunscription_jce_code', 'circunscription_jce_description',
      'province_jce_id', 'province_jce_description', 'province_uuid',
      'municipality_jce_id', 'municipality_jce_description', 'municipality_uuid',
      'voters_count', 'RegID',
    ],
    map: (r) => ({
      jce_id: parseInt(r.jce_id, 10),
      jce_code: r.jce_code,
      jce_description: r.jce_description,
      enclosure_jce_id: parseInt(r.enclosure_jce_id, 10),
      enclosure_jce_code: r.enclosure_jce_code,
      enclosure_jce_description: r.enclosure_jce_description,
      enclosure_jce_address: r.enclosure_jce_address,
      circunscription_jce_id: parseInt(r.circunscription_jce_id, 10),
      circunscription_jce_code: r.circunscription_jce_code,
      circunscription_jce_description: r.circunscription_jce_description,
      province_jce_id: parseInt(r.province_jce_id, 10),
      province_jce_description: r.province_jce_description,
      municipality_jce_id: parseInt(r.municipality_jce_id, 10),
      municipality_jce_description: r.municipality_jce_description,
      voters_count: parseInt(r.voters_count, 10) || 0,
    }),
  },
  padron_citizens: {
    targetModel: 'PadronCitizen',
    pk: 'dni',
    sourceColumns: [
      'dni', 'names', 'surname1', 'surname2',
      'province_jce_id', 'municipality_jce_id', 'college_jce_id', 'college_origin_jce_id',
      'sex_type', 'birth_date',
    ],
    map: (r) => ({
      dni: String(r.dni).padStart(11, '0').slice(0, 11),
      names: r.names,
      surname1: r.surname1 || null,
      surname2: r.surname2 || null,
      sex_type: r.sex_type === 'male' || r.sex_type === 'female' ? r.sex_type : null,
      birth_date: r.birth_date ? r.birth_date.slice(0, 10) : null,
      province_jce_id: r.province_jce_id !== null ? parseInt(r.province_jce_id, 10) : null,
      municipality_jce_id: r.municipality_jce_id !== null ? parseInt(r.municipality_jce_id, 10) : null,
      college_jce_id: r.college_jce_id !== null ? parseInt(r.college_jce_id, 10) : null,
      college_origin_jce_id: r.college_origin_jce_id !== null ? parseInt(r.college_origin_jce_id, 10) : null,
    }),
  },
};

// ---------- Parser de tuples MySQL VALUES ----------

/**
 * Parsea una cadena tipo `(v1,v2,...),(v1,v2,...),...` que viene del INSERT VALUES.
 * Maneja:
 *  - Strings con comillas simples y backslash escapes (\'  \\  \n  \r  \t  \0  \")
 *  - NULL literal
 *  - Numeros
 *  - Comas dentro de strings
 *
 * Devuelve un array de arrays (cada inner array es un tuple).
 *
 * Esta funcion es performance-critical (corre millones de veces para padron_citizens).
 * No usa regex ni split: parsing char-by-char con state machine.
 */
function parseValuesSection(valuesStr) {
  const tuples = [];
  let i = 0;
  const n = valuesStr.length;

  while (i < n) {
    // Buscar inicio de tuple '('
    while (i < n && valuesStr[i] !== '(') i++;
    if (i >= n) break;
    i++; // skip '('

    const tuple = [];
    let field = '';
    let inString = false;
    let stringValue = null;

    while (i < n) {
      const c = valuesStr[i];

      if (inString) {
        if (c === '\\') {
          // Escape sequence
          const next = valuesStr[i + 1];
          if (next === '\'') stringValue += '\'';
          else if (next === '\\') stringValue += '\\';
          else if (next === '"') stringValue += '"';
          else if (next === 'n') stringValue += '\n';
          else if (next === 'r') stringValue += '\r';
          else if (next === 't') stringValue += '\t';
          else if (next === '0') stringValue += '\0';
          else if (next === 'Z') stringValue += '\x1a';
          else stringValue += next;
          i += 2;
          continue;
        }
        if (c === '\'') {
          // Cierre de string
          inString = false;
          tuple.push(stringValue);
          stringValue = null;
          i++;
          // Esperamos coma o paren cierre
          continue;
        }
        stringValue += c;
        i++;
        continue;
      }

      // Fuera de string
      if (c === '\'') {
        inString = true;
        stringValue = '';
        i++;
        continue;
      }
      if (c === ',') {
        // Si field tiene contenido (numero o NULL), pushearlo
        if (field.length > 0) {
          tuple.push(parseScalar(field));
          field = '';
        }
        i++;
        continue;
      }
      if (c === ')') {
        if (field.length > 0) {
          tuple.push(parseScalar(field));
          field = '';
        }
        tuples.push(tuple);
        i++;
        break;
      }
      if (c === ' ' || c === '\t' || c === '\n' || c === '\r') {
        i++;
        continue;
      }
      field += c;
      i++;
    }
  }

  return tuples;
}

function parseScalar(s) {
  if (s === 'NULL' || s === 'null') return null;
  // Mysqldump usa numeros tal cual; los devolvemos como string para que el map los convierta
  return s;
}

/**
 * Convierte un array de tuples a un array de objects usando los nombres de columna.
 */
function tuplesToObjects(tuples, columnNames) {
  return tuples.map((tuple) => {
    const obj = {};
    for (let i = 0; i < columnNames.length; i++) {
      obj[columnNames[i]] = tuple[i] !== undefined ? tuple[i] : null;
    }
    return obj;
  });
}

// ---------- Importer ----------

const BATCH_SIZE_BIG = 5000; // padron_citizens
const BATCH_SIZE_SMALL = 1000; // resto

async function upsertBatch(targetModel, records, sourceHash, importedAt) {
  if (records.length === 0) return 0;

  const enriched = records.map((r) => ({
    ...r,
    source_hash: sourceHash,
    imported_at: importedAt,
    deleted_at: null,
  }));

  const updateOnDuplicate = Object.keys(enriched[0]).filter(
    (k) => k !== targetModel.primaryKeyAttribute
  );

  await targetModel.bulkCreate(enriched, {
    updateOnDuplicate,
    returning: false,
    validate: false,
    logging: false,
  });

  return enriched.length;
}

async function sha256File(filePath) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(filePath);
    stream.on('error', reject);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('end', () => resolve(hash.digest('hex')));
  });
}

function parseArgs(argv) {
  const args = { dumpPath: null, skipTables: new Set(), onlyTables: null };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--skip-table=')) {
      args.skipTables.add(a.slice('--skip-table='.length));
    } else if (a.startsWith('--only=')) {
      args.onlyTables = new Set(a.slice('--only='.length).split(','));
    } else if (!a.startsWith('--')) {
      args.dumpPath = a;
    }
  }
  return args;
}

async function main() {
  const args = parseArgs(process.argv);
  if (!args.dumpPath) {
    console.error('Uso: node src/etl/import-from-dump-stream.js /ruta/al/dump.sql [--only=tbl1,tbl2] [--skip-table=tblX]');
    process.exit(1);
  }
  if (!fs.existsSync(args.dumpPath)) {
    console.error('Dump no encontrado:', args.dumpPath);
    process.exit(1);
  }

  const startedAt = new Date();
  logger.info('ETL stream import iniciando', { dump: args.dumpPath });

  logger.info('Calculando SHA-256 del dump (esto puede tardar 10-30s)...');
  const sourceHash = await sha256File(args.dumpPath);
  logger.info('SHA-256', { hash: sourceHash });

  await models.sequelize.authenticate();
  logger.info('Postgres conectado');

  const importedAt = new Date();
  const stats = {};
  for (const tbl of Object.keys(TABLE_MAP)) {
    stats[tbl] = { lines_with_inserts: 0, tuples_parsed: 0, rows_upserted: 0, last_log: 0 };
  }

  // Stream del archivo
  const stream = fs.createReadStream(args.dumpPath);
  const rl = readline.createInterface({ input: stream, crlfDelay: Infinity });

  let lineNum = 0;
  let currentBatch = { table: null, rows: [] };

  async function flushBatch() {
    if (!currentBatch.table || currentBatch.rows.length === 0) return;
    const def = TABLE_MAP[currentBatch.table];
    const targetModel = models[def.targetModel];
    const inserted = await upsertBatch(targetModel, currentBatch.rows, sourceHash, importedAt);
    stats[currentBatch.table].rows_upserted += inserted;
    currentBatch.rows = [];
  }

  for await (const line of rl) {
    lineNum++;

    // Solo nos importan lineas que empiezan con INSERT INTO `padron_*`
    if (!line.startsWith('INSERT INTO `padron')) continue;

    // Extraer nombre de tabla
    const m = line.match(/^INSERT INTO `(padron_[a-z_]+)` VALUES /);
    if (!m) continue;
    const tableName = m[1];

    if (!TABLE_MAP[tableName]) continue;
    if (args.onlyTables && !args.onlyTables.has(tableName)) continue;
    if (args.skipTables.has(tableName)) continue;

    // Cambio de tabla -> flush
    if (currentBatch.table && currentBatch.table !== tableName) {
      await flushBatch();
    }
    currentBatch.table = tableName;

    const def = TABLE_MAP[tableName];
    stats[tableName].lines_with_inserts++;

    // El valuesStr empieza despues de "INSERT INTO `padron_X` VALUES " y termina con ";"
    const valuesStart = line.indexOf('VALUES ') + 'VALUES '.length;
    let valuesStr = line.slice(valuesStart);
    if (valuesStr.endsWith(';')) valuesStr = valuesStr.slice(0, -1);

    const tuples = parseValuesSection(valuesStr);
    stats[tableName].tuples_parsed += tuples.length;

    const rawObjects = tuplesToObjects(tuples, def.sourceColumns);
    const mappedObjects = rawObjects.map(def.map);
    currentBatch.rows.push(...mappedObjects);

    const batchLimit = tableName === 'padron_citizens' ? BATCH_SIZE_BIG : BATCH_SIZE_SMALL;
    while (currentBatch.rows.length >= batchLimit) {
      const slice = currentBatch.rows.splice(0, batchLimit);
      const targetModel = models[def.targetModel];
      const inserted = await upsertBatch(targetModel, slice, sourceHash, importedAt);
      stats[tableName].rows_upserted += inserted;

      // Log progreso cada 50k filas
      if (stats[tableName].rows_upserted - stats[tableName].last_log >= 50000) {
        logger.info(`  ${tableName}: ${stats[tableName].rows_upserted} rows upserted`);
        stats[tableName].last_log = stats[tableName].rows_upserted;
      }
    }
  }

  // Flush final
  await flushBatch();

  const finishedAt = new Date();
  const durationMs = finishedAt - startedAt;
  const report = {
    started_at: startedAt.toISOString(),
    finished_at: finishedAt.toISOString(),
    duration_ms: durationMs,
    duration_human: `${Math.round(durationMs / 1000)}s`,
    source_file: path.basename(args.dumpPath),
    source_hash: sourceHash,
    tables: stats,
  };

  // Guardar reporte
  const reportDir = path.join(__dirname, '..', '..', 'storage', 'etl-reports');
  if (!fs.existsSync(reportDir)) fs.mkdirSync(reportDir, { recursive: true });
  const reportFile = path.join(
    reportDir,
    `stream-import-${startedAt.toISOString().replace(/[:.]/g, '-')}.json`
  );
  fs.writeFileSync(reportFile, JSON.stringify(report, null, 2));

  console.log('\n========== ETL STREAM IMPORT REPORT ==========');
  console.log(JSON.stringify(report, null, 2));
  console.log('==============================================\n');
  logger.info('ETL stream import COMPLETO', { reportFile });

  await models.sequelize.close();
  process.exit(0);
}

main().catch((err) => {
  console.error('ETL stream import FALLO:', err);
  process.exit(1);
});
