'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('padron_colleges', {
      jce_id: {
        type: Sequelize.INTEGER,
        primaryKey: true,
        allowNull: false,
      },
      jce_code: { type: Sequelize.STRING(191), allowNull: true },
      jce_description: { type: Sequelize.STRING(191), allowNull: true },
      enclosure_jce_id: { type: Sequelize.INTEGER, allowNull: true },
      enclosure_jce_code: { type: Sequelize.STRING(191), allowNull: true },
      enclosure_jce_description: { type: Sequelize.STRING(191), allowNull: true },
      enclosure_jce_address: { type: Sequelize.STRING(500), allowNull: true },
      circunscription_jce_id: { type: Sequelize.INTEGER, allowNull: true },
      circunscription_jce_code: { type: Sequelize.STRING(191), allowNull: true },
      circunscription_jce_description: { type: Sequelize.STRING(191), allowNull: true },
      province_jce_id: {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: { model: 'padron_provinces', key: 'jce_id' },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL',
      },
      province_jce_description: { type: Sequelize.STRING(191), allowNull: true },
      municipality_jce_id: {
        type: Sequelize.INTEGER,
        allowNull: true,
        references: { model: 'padron_municipalities', key: 'jce_id' },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL',
      },
      municipality_jce_description: { type: Sequelize.STRING(191), allowNull: true },
      voters_count: { type: Sequelize.INTEGER, defaultValue: 0 },
      source_hash: { type: Sequelize.STRING(64), allowNull: true },
      imported_at: { type: Sequelize.DATE, allowNull: true },
      deleted_at: { type: Sequelize.DATE, allowNull: true },
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
    });

    await queryInterface.addIndex('padron_colleges', ['province_jce_id']);
    await queryInterface.addIndex('padron_colleges', ['municipality_jce_id']);
    await queryInterface.addIndex('padron_colleges', ['enclosure_jce_id']);
  },

  async down(queryInterface) {
    await queryInterface.dropTable('padron_colleges');
  },
};
