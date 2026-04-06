module.exports = (sequelize, DataTypes) => {
  const QueryAuditLog = sequelize.define(
    'QueryAuditLog',
    {
      id: {
        type: DataTypes.UUID,
        primaryKey: true,
        defaultValue: DataTypes.UUIDV4,
      },
      consumer_id: {
        type: DataTypes.UUID,
        allowNull: true,
      },
      consumer_name: {
        type: DataTypes.STRING(191),
        allowNull: true,
        comment: 'denormalizado para evitar JOIN en queries de auditoria',
      },
      method: {
        type: DataTypes.STRING(10),
        allowNull: false,
      },
      endpoint: {
        type: DataTypes.STRING(255),
        allowNull: false,
      },
      cedula_hash: {
        type: DataTypes.STRING(64),
        allowNull: true,
        comment: 'sha256(cedula + AUDIT_CEDULA_PEPPER). Cumple Ley 172-13: no almacenar PII en logs',
      },
      ip: {
        type: DataTypes.STRING(45),
        allowNull: true,
      },
      user_agent: {
        type: DataTypes.STRING(500),
        allowNull: true,
      },
      response_status: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      response_time_ms: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      error_code: {
        type: DataTypes.STRING(64),
        allowNull: true,
      },
    },
    {
      tableName: 'query_audit_log',
      underscored: true,
      timestamps: true,
      updatedAt: false,
      indexes: [
        { fields: ['consumer_id', 'created_at'] },
        { fields: ['endpoint'] },
        { fields: ['cedula_hash'] },
        { fields: ['created_at'] },
      ],
    }
  );

  return QueryAuditLog;
};
