/**
 * ETL one-shot: importa el dump MySQL completo del padron a Postgres.
 *
 * Uso:
 *   node src/etl/import-dump.js /ruta/al/dump.sql [--skip-restore] [--skip-drop]
 *
 * Flags:
 *   --skip-restore  No vuelve a restaurar el dump (asume que ya esta en MySQL)
 *   --skip-drop     No drop la DB temporal MySQL al final (util para inspeccionar)
 */
require('dotenv').config();

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const logger = require('../utils/logger');
const { ensureDatabase, restoreDump, dropDatabase, streamRows, countRows } = require('./lib/mysqlBridge');
const { TABLES } = require('./lib/tableDefs');
const { upsertBatch, models } = require('./lib/loader');

function parseArgs(argv) {
  const args = { dumpPath: null, skipRestore: false, skipDrop: false };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--skip-restore') args.skipRestore = true;
    else if (a === '--skip-drop') args.skipDrop = true;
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
    console.error('Uso: node src/etl/import-dump.js /ruta/al/dump.sql');
    process.exit(1);
  }

  const startedAt = new Date();
  const report = {
    started_at: startedAt.toISOString(),
    finished_at: null,
    duration_ms: 0,
    source_file: path.basename(args.dumpPath),
    source_hash: null,
    tables: {},
  };

  try {
    logger.info('Calculando SHA-256 del dump...', { file: args.dumpPath });
    report.source_hash = await sha256File(args.dumpPath);
    logger.info('SHA-256', { hash: report.source_hash });

    if (!args.skipRestore) {
      logger.info('Creando DB temporal MySQL...');
      await ensureDatabase();
      logger.info('Restaurando dump (esto puede tardar varios minutos)...');
      await restoreDump(args.dumpPath);
      logger.info('Dump restaurado');
    } else {
      logger.info('--skip-restore: usando MySQL temporal existente');
    }

    await models.sequelize.authenticate();
    logger.info('Postgres conectado');

    const importedAt = new Date();

    for (const def of TABLES) {
      logger.info(`Importando ${def.source}...`);
      const total = await countRows(def.source);
      logger.info(`  ${total} filas en origen`);

      const targetModel = models[def.target];
      let inserted = 0;
      let processed = 0;

      const BATCH = def.source === 'padron_citizens' ? 5000 : 1000;
      for await (const { rows } of streamRows(def.source, def.columns, BATCH)) {
        const mapped = rows.map(def.mapRow);
        const r = await upsertBatch(targetModel, mapped, report.source_hash, importedAt);
        inserted += r.inserted;
        processed += rows.length;
        if (processed % (BATCH * 10) === 0 || processed === total) {
          logger.info(`  ${def.source}: ${processed}/${total}`);
        }
      }

      report.tables[def.source] = { inserted, total_in_source: total };
    }

    if (!args.skipDrop) {
      logger.info('Drop DB temporal MySQL...');
      await dropDatabase();
    }

    report.finished_at = new Date().toISOString();
    report.duration_ms = Date.now() - startedAt.getTime();

    // Guardar reporte
    const reportDir = path.join(__dirname, '..', '..', 'storage', 'etl-reports');
    if (!fs.existsSync(reportDir)) fs.mkdirSync(reportDir, { recursive: true });
    const reportFile = path.join(
      reportDir,
      `import-${startedAt.toISOString().replace(/[:.]/g, '-')}.json`
    );
    fs.writeFileSync(reportFile, JSON.stringify(report, null, 2));

    logger.info('ETL import completado', { report: reportFile });
    console.log(JSON.stringify(report, null, 2));

    await models.sequelize.close();
    process.exit(0);
  } catch (err) {
    logger.error('ETL import fallo', { err: err.message, stack: err.stack });
    console.error(err);
    process.exit(1);
  }
}

main();
