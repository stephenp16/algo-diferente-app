module.exports = (sequelize, DataTypes) => {
  const MobilizationBudget = sequelize.define('MobilizationBudget', {
    id: {
      type: DataTypes.CHAR(36),
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4
    },
    mobilization_id: {
      type: DataTypes.CHAR(36),
      allowNull: false
    },
    item_name: {
      type: DataTypes.STRING(255),
      allowNull: false
    },
    budgeted_amount: {
      type: DataTypes.DECIMAL(10, 2)
    },
    spent_amount: {
      type: DataTypes.DECIMAL(10, 2),
      defaultValue: 0
    },
    receipt_url: {
      type: DataTypes.STRING(500)
    },
    expense_description: {
      type: DataTypes.TEXT
    },
    published: {
      type: DataTypes.BOOLEAN,
      defaultValue: false
    }
  }, {
    tableName: 'mobilization_budgets',
    underscored: true,
    timestamps: true
  });

  return MobilizationBudget;
};
