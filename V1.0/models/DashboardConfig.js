module.exports = (sequelize, DataTypes) => {
  const DashboardConfig = sequelize.define('DashboardConfig', {
    id: {
      type: DataTypes.CHAR(36),
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4
    },
    user_id: {
      type: DataTypes.CHAR(36),
      allowNull: false
    },
    widgets_order: {
      type: DataTypes.JSON
    },
    default_filters: {
      type: DataTypes.JSON
    },
    refresh_interval: {
      type: DataTypes.INTEGER,
      defaultValue: 3600
    }
  }, {
    tableName: 'dashboard_configs',
    underscored: true,
    timestamps: true,
    indexes: [
      { fields: ['user_id'] }
    ]
  });

  return DashboardConfig;
};
