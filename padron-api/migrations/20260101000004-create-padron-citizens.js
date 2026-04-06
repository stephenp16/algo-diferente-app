'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('padron_citizens', {
      dni: {
        type: Sequelize.STRING(11),
        primaryKey: true,
        allowNull: false,
      },
      names: { type: Sequelize.STRING(191), allowNull: false },
      surname1: { type: Sequelize.STRING(191), allowNull: true },
      surname2: { type: Sequelize.STRING(191), allowNull: true },
      sex_type: { type: Sequelize.ENUM('male', 'female'), allowNull: true },
      birth_date: { type: Sequelize.DATEONLY, allowNull: true },
      province_jce_id: { type: Sequelize.INTEGER, allowNull: true },
      municipality_jce_id: { type: Sequelize.INTEGER, allowNull: true },
      college_jce_id: { type: Sequelize.INTEGER, allowNull: true },
      college_origin_jce_id: { type: Sequelize.INTEGER, allowNull: true },
      source_hash: { type: Sequelize.STRING(64), allowNull: true },
      imported_at: { type: Sequelize.DATE, allowNull: true },
      deleted_at: { type: Sequelize.DATE, allowNull: true },
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
    });

    await queryInterface.addIndex('padron_citizens', ['province_jce_id']);
    await queryInterface.addIndex('padron_citizens', ['municipality_jce_id']);
    await queryInterface.addIndex('padron_citizens', ['college_jce_id']);
    await queryInterface.addIndex('padron_citizens', ['surname1']);
    // Trigram GIN index para busquedas por nombre (require pg_trgm extension)
    try {
      await queryInterface.sequelize.query('CREATE EXTENSION IF NOT EXISTS pg_trgm;');
      await queryInterface.sequelize.query(
        "CREATE INDEX IF NOT EXISTS padron_citizens_names_trgm_idx ON padron_citizens USING gin (names gin_trgm_ops);"
      );
      await queryInterface.sequelize.query(
        "CREATE INDEX IF NOT EXISTS padron_citizens_surname1_trgm_idx ON padron_citizens USING gin (surname1 gin_trgm_ops);"
      );
    } catch (e) {
      console.warn('No se pudo crear pg_trgm index:', e.message);
    }
  },

  async down(queryInterface) {
    await queryInterface.dropTable('padron_citizens');
  },
};
