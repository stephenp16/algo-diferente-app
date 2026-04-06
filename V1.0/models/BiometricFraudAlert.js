module.exports = (sequelize, DataTypes) => {
  const BiometricFraudAlert = sequelize.define('BiometricFraudAlert', {
    id: {
      type: DataTypes.CHAR(36),
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4
    },
    verification_id: {
      type: DataTypes.CHAR(36),
      allowNull: false
    },
    alert_type: {
      type: DataTypes.STRING(100),
      allowNull: false
    },
    risk_level: {
      type: DataTypes.STRING(50)
    },
    details: {
      type: DataTypes.JSON
    },
    reviewed_by: {
      type: DataTypes.CHAR(36)
    },
    review_date: {
      type: DataTypes.DATE
    }
  }, {
    tableName: 'biometric_fraud_alerts',
    underscored: true,
    timestamps: true,
    indexes: [
      { fields: ['verification_id'] },
      { fields: ['alert_type'] },
      { fields: ['risk_level'] }
    ]
  });

  return BiometricFraudAlert;
};
