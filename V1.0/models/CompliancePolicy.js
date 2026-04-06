module.exports = (sequelize, DataTypes) => {
  const CompliancePolicy = sequelize.define('CompliancePolicy', {
    id: {
      type: DataTypes.CHAR(36),
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4
    },
    name: {
      type: DataTypes.STRING(255),
      allowNull: false
    },
    description: {
      type: DataTypes.TEXT
    },
    policy_type: {
      type: DataTypes.STRING(100)
    },
    requirements: {
      type: DataTypes.JSON
    },
    status: {
      type: DataTypes.STRING(50),
      defaultValue: 'ACTIVE'
    },
    effective_date: {
      type: DataTypes.DATE
    },
    review_date: {
      type: DataTypes.DATE
    },
    owner_id: {
      type: DataTypes.CHAR(36)
    }
  }, {
    tableName: 'compliance_policies',
    underscored: true,
    timestamps: true
  });

  return CompliancePolicy;
};
