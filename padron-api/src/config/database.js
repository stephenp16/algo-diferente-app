/**
 * Conexion Sequelize -> PostgreSQL para padron-api.
 */
const { Sequelize } = require('sequelize');

const sequelize = new Sequelize(
  process.env.PADRON_DB_NAME || 'padron_electoral',
  process.env.PADRON_DB_USER || 'padron_user',
  process.env.PADRON_DB_PASSWORD || '',
  {
    host: process.env.PADRON_DB_HOST || 'localhost',
    port: parseInt(process.env.PADRON_DB_PORT, 10) || 5432,
    dialect: 'postgres',
    logging: process.env.PADRON_DB_LOGGING === 'true' ? console.log : false,
    pool: {
      max: parseInt(process.env.PADRON_DB_POOL_MAX, 10) || 20,
      min: parseInt(process.env.PADRON_DB_POOL_MIN, 10) || 2,
      acquire: 30000,
      idle: 10000,
    },
    define: {
      underscored: true,
      timestamps: true,
    },
  }
);

module.exports = sequelize;
