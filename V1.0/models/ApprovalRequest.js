module.exports = (sequelize, DataTypes) => {
  const ApprovalRequest = sequelize.define('ApprovalRequest', {
    id: {
      type: DataTypes.CHAR(36),
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4
    },
    workflow_id: {
      type: DataTypes.CHAR(36),
      allowNull: false
    },
    entity_type: {
      type: DataTypes.STRING(100)
    },
    entity_id: {
      type: DataTypes.CHAR(36)
    },
    current_step: {
      type: DataTypes.INTEGER,
      defaultValue: 1
    },
    status: {
      type: DataTypes.STRING(50),
      defaultValue: 'PENDING'
    },
    requested_by: {
      type: DataTypes.CHAR(36),
      allowNull: false
    },
    approved_by: {
      type: DataTypes.CHAR(36)
    },
    approval_date: {
      type: DataTypes.DATE
    },
    rejection_reason: {
      type: DataTypes.TEXT
    },
    data: {
      type: DataTypes.JSON
    }
  }, {
    tableName: 'approval_requests',
    underscored: true,
    timestamps: true
  });

  return ApprovalRequest;
};
