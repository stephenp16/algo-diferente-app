'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('query_audit_log', {
      id: {
        type: Sequelize.UUID,
        primaryKey: true,
        defaultValue: Sequelize.literal('gen_random_uuid()'),
      },
      consumer_id: {
        type: Sequelize.UUID,
        allowNull: true,
        references: { model: 'api_consumers', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL',
      },
      consumer_name: { type: Sequelize.STRING(191), allowNull: true },
      method: { type: Sequelize.STRING(10), allowNull: false },
      endpoint: { type: Sequelize.STRING(255), allowNull: false },
      cedula_hash: { type: Sequelize.STRING(64), allowNull: true },
      ip: { type: Sequelize.STRING(45), allowNull: true },
      user_agent: { type: Sequelize.STRING(500), allowNull: true },
      response_status: { type: Sequelize.INTEGER, allowNull: true },
      response_time_ms: { type: Sequelize.INTEGER, allowNull: true },
      error_code: { type: Sequelize.STRING(64), allowNull: true },
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
    });

    await queryInterface.addIndex('query_audit_log', ['consumer_id', 'created_at']);
    await queryInterface.addIndex('query_audit_log', ['endpoint']);
    await queryInterface.addIndex('query_audit_log', ['cedula_hash']);
    await queryInterface.addIndex('query_audit_log', ['created_at']);
  },

  async down(queryInterface) {
    await queryInterface.dropTable('query_audit_log');
  },
};
