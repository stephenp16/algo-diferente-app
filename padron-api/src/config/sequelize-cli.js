/**
 * Config para sequelize-cli (migrations).
 * Lee de .env igual que el resto de la app.
 */
require('dotenv').config();

const base = {
  username: process.env.PADRON_DB_USER || 'padron_user',
  password: process.env.PADRON_DB_PASSWORD || '',
  database: process.env.PADRON_DB_NAME || 'padron_electoral',
  host: process.env.PADRON_DB_HOST || 'localhost',
  port: parseInt(process.env.PADRON_DB_PORT, 10) || 5432,
  dialect: 'postgres',
  logging: false,
  define: {
    underscored: true,
    timestamps: true,
  },
};

module.exports = {
  development: base,
  test: { ...base, database: `${base.database}_test` },
  production: base,
};
