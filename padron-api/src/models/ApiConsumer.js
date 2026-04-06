module.exports = (sequelize, DataTypes) => {
  const ApiConsumer = sequelize.define(
    'ApiConsumer',
    {
      id: {
        type: DataTypes.UUID,
        primaryKey: true,
        defaultValue: DataTypes.UUIDV4,
      },
      name: {
        type: DataTypes.STRING(191),
        allowNull: false,
        unique: true,
      },
      api_key_prefix: {
        type: DataTypes.STRING(16),
        allowNull: false,
        unique: true,
        comment: 'Primeros 16 chars del api_key (lookup rapido sin exponer el hash bcrypt completo)',
      },
      api_key_hash: {
        type: DataTypes.STRING(255),
        allowNull: false,
        comment: 'bcrypt hash del api_key completo',
      },
      api_secret_hash: {
        type: DataTypes.STRING(255),
        allowNull: false,
        comment: 'bcrypt hash del api_secret usado en HMAC',
      },
      allowed_endpoints: {
        type: DataTypes.JSONB,
        allowNull: true,
        defaultValue: null,
        comment: 'array de patterns ej ["GET /v1/citizens/*"], null = todos',
      },
      rate_limit_per_min: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 120,
      },
      is_active: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: true,
      },
      contact_email: {
        type: DataTypes.STRING(191),
        allowNull: true,
      },
      notes: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
      last_used_at: {
        type: DataTypes.DATE,
        allowNull: true,
      },
    },
    {
      tableName: 'api_consumers',
      underscored: true,
      timestamps: true,
      indexes: [{ fields: ['api_key_prefix'], unique: true }, { fields: ['is_active'] }],
    }
  );

  return ApiConsumer;
};
