'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('padron_provinces', {
      jce_id: {
        type: Sequelize.INTEGER,
        primaryKey: true,
        allowNull: false,
      },
      name: {
        type: Sequelize.STRING(191),
        allowNull: false,
      },
      reg_id: {
        type: Sequelize.UUID,
        allowNull: true,
      },
      source_hash: {
        type: Sequelize.STRING(64),
        allowNull: true,
      },
      imported_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      deleted_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      created_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      },
      updated_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
      },
    });

    await queryInterface.addIndex('padron_provinces', ['name']);
  },

  async down(queryInterface) {
    await queryInterface.dropTable('padron_provinces');
  },
};
