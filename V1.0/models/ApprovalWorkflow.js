module.exports = (sequelize, DataTypes) => {
  const ApprovalWorkflow = sequelize.define('ApprovalWorkflow', {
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
    entity_type: {
      type: DataTypes.STRING(100),
      allowNull: false
    },
    active: {
      type: DataTypes.BOOLEAN,
      defaultValue: true
    }
  }, {
    tableName: 'approval_workflows',
    underscored: true,
    timestamps: true
  });

  return ApprovalWorkflow;
};
