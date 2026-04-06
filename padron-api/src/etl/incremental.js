/**
 * ETL incremental: refresca el padron Postgres con un dump nuevo, manteniendo idempotencia.
 *
 * Diferencia con import-dump.js:
 *  - Hace UPSERT (no es solo insert)
 *  - Detecta filas borradas (PKs que ya no existen en el dump nuevo) y las marca con deleted_at
 *  - Reporta insertados/actualizados/borrados separadamente
 */
require('dotenv').config();

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const logger = require('../utils/logger');
const { ensureDatabase, restoreDump, dropDatabase, streamRows, countRows, listAllPks } = require('./lib/mysqlBridge');
const { TABLES } = require('./lib/tableDefs');
const { upsertBatch, softDeleteRemoved, models } = require('./lib/loader');

function parseArgs(argv) {
  const args = { dumpPath: null, skipRestore: false, skipDrop: false, skipDeletes: false };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--skip-restore') args.skipRestore = true;
    else if (a === '--skip-drop') args.skipDrop = true;
    else if (a === '--skip-deletes') args.skipDeletes = true;
    else if (!a.startsWith('--')) args.dumpPath = a;
  }
  return args;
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

async function main() {
  const args = parseArgs(process.argv);
  if (!args.dumpPath) {
    console.error('Uso: node src/etl/incremental.js /ruta/al/nuevo-dump.sql');
    process.exit(1);
  }

  const startedAt = new Date();
  const report = {
    started_at: startedAt.toISOString(),
    finished_at: null,
    duration_ms: 0,
    source_file: path.basename(args.dumpPath),
    source_hash: null,
    mode: 'incremental',
    tables: {},
  };

  try {
    logger.info('Calculando SHA-256 del dump...');
    report.source_hash = await sha256File(args.dumpPath);

    if (!args.skipRestore) {
      logger.info('Creando DB temporal MySQL...');
      await ensureDatabase();
      logger.info('Restaurando dump...');
      await restoreDump(args.dumpPath);
    }

    await models.sequelize.authenticate();
    const importedAt = new Date();

    for (const def of TABLES) {
      logger.info(`Refrescando ${def.source}...`);
      const total = await countRows(def.source);
      logger.info(`  ${total} filas en origen`);

      const targetModel = models[def.target];
      let processed = 0;

      const BATCH = def.source === 'padron_citizens' ? 5000 : 1000;
      for await (const { rows } of streamRows(def.source, def.columns, BATCH)) {
        const mapped = rows.map(def.mapRow);
        await upsertBatch(targetModel, mapped, report.source_hash, importedAt);
        processed += rows.length;
        if (processed % (BATCH * 10) === 0 || processed === total) {
          logger.info(`  ${def.source}: ${processed}/${total}`);
        }
      }

      let softDeleted = 0;
      if (!args.skipDeletes) {
        logger.info(`  detectando filas borradas en ${def.source}...`);
        const currentPks = await listAllPks(def.source, def.pk);
        softDeleted = await softDeleteRemoved(targetModel, def.pk, currentPks, report.source_hash);
        logger.info(`  ${softDeleted} filas marcadas como deleted_at`);
      }

      report.tables[def.source] = {
        upserted: processed,
        soft_deleted: softDeleted,
        total_in_source: total,
      };
    }

    if (!args.skipDrop) {
      logger.info('Drop DB temporal MySQL...');
      await dropDatabase();
    }

    report.finished_at = new Date().toISOString();
    report.duration_ms = Date.now() - startedAt.getTime();

    const reportDir = path.join(__dirname, '..', '..', 'storage', 'etl-reports');
    if (!fs.existsSync(reportDir)) fs.mkdirSync(reportDir, { recursive: true });
    const reportFile = path.join(
      reportDir,
      `incremental-${startedAt.toISOString().replace(/[:.]/g, '-')}.json`
    );
    fs.writeFileSync(reportFile, JSON.stringify(report, null, 2));

    logger.info('ETL incremental completado', { report: reportFile });
    console.log(JSON.stringify(report, null, 2));

    await models.sequelize.close();
    process.exit(0);
  } catch (err) {
    logger.error('ETL incremental fallo', { err: err.message, stack: err.stack });
    console.error(err);
    process.exit(1);
  }
}

main();
