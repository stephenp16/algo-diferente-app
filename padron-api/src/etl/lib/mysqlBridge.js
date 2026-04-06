/**
 * Bridge para restaurar el dump MySQL en una DB temporal y leer las tablas del padron.
 *
 * Usa el cliente mysql nativo (mysql2/promise). El dump se restaura via shell `mysql < file.sql`
 * porque mysql2 no maneja statements compuestos del dump.
 */
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

function getMySqlConfig() {
  return {
    host: process.env.MYSQL_TMP_HOST || 'localhost',
    port: parseInt(process.env.MYSQL_TMP_PORT, 10) || 3306,
    user: process.env.MYSQL_TMP_USER || 'root',
    password: process.env.MYSQL_TMP_PASSWORD || '',
    database: process.env.MYSQL_TMP_DB || 'pedsystem_tmp_etl',
  };
}

async function ensureDatabase() {
  const cfg = getMySqlConfig();
  const conn = await mysql.createConnection({
    host: cfg.host,
    port: cfg.port,
    user: cfg.user,
    password: cfg.password,
  });
  await conn.query(`DROP DATABASE IF EXISTS \`${cfg.database}\``);
  await conn.query(`CREATE DATABASE \`${cfg.database}\` DEFAULT CHARACTER SET utf8mb4`);
  await conn.end();
}

function restoreDump(dumpPath) {
  return new Promise((resolve, reject) => {
    const cfg = getMySqlConfig();
    if (!fs.existsSync(dumpPath)) {
      return reject(new Error(`Dump no encontrado: ${dumpPath}`));
    }

    const args = [
      '-h', cfg.host,
      '-P', String(cfg.port),
      '-u', cfg.user,
    ];
    if (cfg.password) args.push(`-p${cfg.password}`);
    args.push(cfg.database);

    const proc = spawn('mysql', args, { stdio: ['pipe', 'inherit', 'inherit'] });
    const stream = fs.createReadStream(dumpPath);
    stream.pipe(proc.stdin);

    proc.on('error', reject);
    proc.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`mysql restore exited with code ${code}`));
    });
  });
}

async function dropDatabase() {
  const cfg = getMySqlConfig();
  const conn = await mysql.createConnection({
    host: cfg.host,
    port: cfg.port,
    user: cfg.user,
    password: cfg.password,
  });
  await conn.query(`DROP DATABASE IF EXISTS \`${cfg.database}\``);
  await conn.end();
}

async function getMysqlConnection() {
  const cfg = getMySqlConfig();
  return mysql.createConnection(cfg);
}

async function* streamRows(table, columns, batchSize = 5000) {
  const conn = await getMysqlConnection();
  try {
    const colList = columns.map((c) => `\`${c}\``).join(', ');
    const [countRows] = await conn.query(`SELECT COUNT(*) AS c FROM \`${table}\``);
    const total = countRows[0].c;
    let offset = 0;
    while (offset < total) {
      const [rows] = await conn.query(
        `SELECT ${colList} FROM \`${table}\` ORDER BY ${columns[0]} LIMIT ? OFFSET ?`,
        [batchSize, offset]
      );
      if (rows.length === 0) break;
      yield { rows, offset, total };
      offset += rows.length;
    }
  } finally {
    await conn.end();
  }
}

async function countRows(table) {
  const conn = await getMysqlConnection();
  try {
    const [rows] = await conn.query(`SELECT COUNT(*) AS c FROM \`${table}\``);
    return rows[0].c;
  } finally {
    await conn.end();
  }
}

async function listAllPks(table, pkColumn) {
  const conn = await getMysqlConnection();
  try {
    const [rows] = await conn.query(`SELECT \`${pkColumn}\` AS pk FROM \`${table}\``);
    return new Set(rows.map((r) => r.pk));
  } finally {
    await conn.end();
  }
}

module.exports = {
  ensureDatabase,
  restoreDump,
  dropDatabase,
  streamRows,
  countRows,
  listAllPks,
  getMySqlConfig,
};
