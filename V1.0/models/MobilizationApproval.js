module.exports = (sequelize, DataTypes) => {
  const MobilizationApproval = sequelize.define('MobilizationApproval', {
    id: {
      type: DataTypes.CHAR(36),
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4
    },
    mobilization_id: {
      type: DataTypes.CHAR(36),
      allowNull: false
    },
    admin_id: {
      type: DataTypes.CHAR(36),
      allowNull: false
    },
    cause_clarity_score: {
      type: DataTypes.INTEGER
    },
    legality_score: {
      type: DataTypes.INTEGER
    },
    documentation_score: {
      type: DataTypes.INTEGER
    },
    fraud_risk_score: {
      type: DataTypes.INTEGER
    },
    total_score: {
      type: DataTypes.INTEGER
    },
    decision: {
      type: DataTypes.STRING(50)
    },
    reason: {
      type: DataTypes.TEXT
    },
    review_date: {
      type: DataTypes.DATEONLY,
      defaultValue: DataTypes.NOW
    },
    internal_notes: {
      type: DataTypes.TEXT
    },
    applied_criteria: {
      type: DataTypes.JSON
    }
  }, {
    tableName: 'mobilization_approvals',
    underscored: true,
    timestamps: true
  });

  return MobilizationApproval;
};
