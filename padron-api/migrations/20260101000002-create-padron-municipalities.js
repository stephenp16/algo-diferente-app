'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('padron_municipalities', {
      jce_id: {
        type: Sequelize.INTEGER,
        primaryKey: true,
        allowNull: false,
      },
      name: {
        type: Sequelize.STRING(191),
        allowNull: false,
      },
      province_jce_id: {
        type: Sequelize.INTEGER,
        allowNull: false,
        references: { model: 'padron_provinces', key: 'jce_id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT',
      },
      parent_municipality_jce_id: {
        type: Sequelize.INTEGER,
        allowNull: true,
      },
      is_municipal_district: {
        type: Sequelize.BOOLEAN,
        defaultValue: false,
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

    await queryInterface.addIndex('padron_municipalities', ['province_jce_id']);
    await queryInterface.addIndex('padron_municipalities', ['parent_municipality_jce_id']);
    await queryInterface.addIndex('padron_municipalities', ['name']);
  },

  async down(queryInterface) {
    await queryInterface.dropTable('padron_municipalities');
  },
};
