/**
 * Loader generico que toma rows de MySQL y hace UPSERT en Postgres via Sequelize bulkCreate.
 */
const models = require('../../models');

async function upsertBatch(targetModel, rows, sourceHash, importedAt) {
  if (rows.length === 0) return { inserted: 0, updated: 0 };

  const enriched = rows.map((r) => ({ ...r, source_hash: sourceHash, imported_at: importedAt, deleted_at: null }));

  // Sequelize bulkCreate con updateOnDuplicate hace UPSERT en Postgres
  const updateOnDuplicate = Object.keys(enriched[0]).filter(
    (k) => k !== targetModel.primaryKeyAttribute
  );

  const result = await targetModel.bulkCreate(enriched, {
    updateOnDuplicate,
    returning: false,
    validate: false,
  });

  return { inserted: result.length, updated: 0 };
}

async function softDeleteRemoved(targetModel, pkColumn, currentPks, sourceHash) {
  // Marca como deleted_at las filas cuya PK no esta en el set actual.
  // Solo aplica si el current set tiene al menos 1 elemento (evita borrar todo si el dump esta vacio).
  if (!currentPks || currentPks.size === 0) return 0;

  // Para tablas grandes, hacemos esto en chunks para evitar query >1MB
  const { Op } = require('sequelize');
  const allRows = await targetModel.findAll({
    where: { deleted_at: null },
    attributes: [pkColumn],
    raw: true,
  });

  const toDelete = [];
  for (const row of allRows) {
    if (!currentPks.has(row[pkColumn])) {
      toDelete.push(row[pkColumn]);
    }
  }

  if (toDelete.length === 0) return 0;

  // Chunk de 1000 para el IN
  let total = 0;
  const CHUNK = 1000;
  for (let i = 0; i < toDelete.length; i += CHUNK) {
    const chunk = toDelete.slice(i, i + CHUNK);
    const [affected] = await targetModel.update(
      { deleted_at: new Date() },
      { where: { [pkColumn]: { [Op.in]: chunk } } }
    );
    total += affected;
  }
  return total;
}

module.exports = { upsertBatch, softDeleteRemoved, models };
