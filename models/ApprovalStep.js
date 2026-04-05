module.exports = (sequelize, DataTypes) => {
  const ApprovalStep = sequelize.define('ApprovalStep', {
    id: {
      type: DataTypes.CHAR(36),
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4
    },
    workflow_id: {
      type: DataTypes.CHAR(36),
      allowNull: false
    },
    step_order: {
      type: DataTypes.INTEGER,
      allowNull: false
    },
    name: {
      type: DataTypes.STRING(255)
    },
    approver_role_id: {
      type: DataTypes.CHAR(36)
    },
    approver_user_id: {
      type: DataTypes.CHAR(36)
    },
    auto_approve_after_hours: {
      type: DataTypes.INTEGER
    }
  }, {
    tableName: 'approval_steps',
    underscored: true,
    timestamps: true
  });

  return ApprovalStep;
};
