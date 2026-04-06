'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('api_consumers', {
      id: {
        type: Sequelize.UUID,
        primaryKey: true,
        defaultValue: Sequelize.literal('gen_random_uuid()'),
      },
      name: { type: Sequelize.STRING(191), allowNull: false, unique: true },
      api_key_prefix: { type: Sequelize.STRING(16), allowNull: false, unique: true },
      api_key_hash: { type: Sequelize.STRING(255), allowNull: false },
      api_secret_hash: { type: Sequelize.STRING(255), allowNull: false },
      allowed_endpoints: { type: Sequelize.JSONB, allowNull: true },
      rate_limit_per_min: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 120 },
      is_active: { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true },
      contact_email: { type: Sequelize.STRING(191), allowNull: true },
      notes: { type: Sequelize.TEXT, allowNull: true },
      last_used_at: { type: Sequelize.DATE, allowNull: true },
      created_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
      updated_at: { type: Sequelize.DATE, allowNull: false, defaultValue: Sequelize.literal('CURRENT_TIMESTAMP') },
    });

    await queryInterface.addIndex('api_consumers', ['is_active']);
  },

  async down(queryInterface) {
    await queryInterface.dropTable('api_consumers');
  },
};
