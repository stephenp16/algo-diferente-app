module.exports = (sequelize, DataTypes) => {
  const ConsentRecord = sequelize.define('ConsentRecord', {
    id: {
      type: DataTypes.CHAR(36),
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true
    },
    citizen_id: {
      type: DataTypes.CHAR(36),
      allowNull: false
    },
    consent_type: {
      type: DataTypes.STRING(100),
      allowNull: false
    },
    granted: {
      type: DataTypes.BOOLEAN,
      defaultValue: false
    },
    version: {
      type: DataTypes.INTEGER,
      defaultValue: 1
    },
    ip_address: {
      type: DataTypes.STRING(45)
    },
    user_agent: {
      type: DataTypes.STRING(500)
    },
    revoked_at: {
      type: DataTypes.DATE
    }
  }, {
    tableName: 'consent_records',
    indexes: [
      { fields: ['citizen_id'] },
      { fields: ['consent_type'] }
    ]
  });
  return ConsentRecord;
};
