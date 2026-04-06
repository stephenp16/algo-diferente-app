module.exports = (sequelize, DataTypes) => {
  const AnalyticsSegment = sequelize.define('AnalyticsSegment', {
    id: {
      type: DataTypes.CHAR(36),
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4
    },
    partner_id: {
      type: DataTypes.CHAR(36),
      allowNull: false
    },
    segment_name: {
      type: DataTypes.STRING(255),
      allowNull: false
    },
    description: {
      type: DataTypes.TEXT
    },
    criteria: {
      type: DataTypes.JSON,
      allowNull: false
    },
    citizen_count: {
      type: DataTypes.INTEGER,
      defaultValue: 0
    },
    main_characteristics: {
      type: DataTypes.JSON
    },
    last_update: {
      type: DataTypes.DATE
    }
  }, {
    tableName: 'analytics_segments',
    underscored: true,
    timestamps: true,
    indexes: [
      { fields: ['partner_id'] },
      { fields: ['segment_name'] }
    ]
  });

  return AnalyticsSegment;
};
