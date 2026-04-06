module.exports = (sequelize, DataTypes) => {
  const AuditLog = sequelize.define('AuditLog', {
    id: {
      type: DataTypes.CHAR(36),
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4
    },
    action: {
      type: DataTypes.STRING(255),
      allowNull: false
    },
    entity_type: {
      type: DataTypes.STRING(100)
    },
    entity_id: {
      type: DataTypes.CHAR(36)
    },
    user_id: {
      type: DataTypes.CHAR(36)
    },
    data_before: {
      type: DataTypes.JSON
    },
    data_after: {
      type: DataTypes.JSON
    },
    ip_origin: {
      type: DataTypes.STRING(45)
    },
    user_agent: {
      type: DataTypes.STRING(500)
    }
  }, {
    tableName: 'audit_logs',
    underscored: true,
    timestamps: true,
    updatedAt: false,
    indexes: [
      { fields: ['action'] },
      { fields: ['entity_type', 'entity_id'] },
      { fields: ['user_id'] },
      { fields: ['created_at'] }
    ]
  });

  return AuditLog;
};
