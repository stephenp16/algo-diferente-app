module.exports = (sequelize, DataTypes) => {
  const AnalyticsReport = sequelize.define('AnalyticsReport', {
    id: {
      type: DataTypes.CHAR(36),
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4
    },
    partner_id: {
      type: DataTypes.CHAR(36),
      allowNull: false
    },
    report_type: {
      type: DataTypes.STRING(50),
      allowNull: false
    },
    title: {
      type: DataTypes.STRING(255),
      allowNull: false
    },
    description: {
      type: DataTypes.TEXT
    },
    content: {
      type: DataTypes.JSON,
      allowNull: false
    },
    period_start_date: {
      type: DataTypes.DATE,
      allowNull: false
    },
    period_end_date: {
      type: DataTypes.DATE,
      allowNull: false
    },
    generation_date: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW
    },
    downloads: {
      type: DataTypes.INTEGER,
      defaultValue: 0
    },
    last_download: {
      type: DataTypes.DATE
    }
  }, {
    tableName: 'analytics_reports',
    underscored: true,
    timestamps: true,
    indexes: [
      { fields: ['partner_id'] },
      { fields: ['report_type'] },
      { fields: ['generation_date'] }
    ]
  });

  return AnalyticsReport;
};
