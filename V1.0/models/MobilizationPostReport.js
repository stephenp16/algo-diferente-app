module.exports = (sequelize, DataTypes) => {
  const MobilizationPostReport = sequelize.define('MobilizationPostReport', {
    id: {
      type: DataTypes.CHAR(36),
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4
    },
    mobilization_id: {
      type: DataTypes.CHAR(36),
      allowNull: false
    },
    organizer_id: {
      type: DataTypes.CHAR(36),
      allowNull: false
    },
    actual_attendees: {
      type: DataTypes.INTEGER
    },
    event_photo_urls: {
      type: DataTypes.JSON,
      defaultValue: []
    },
    event_video_url: {
      type: DataTypes.STRING(500)
    },
    narrative_report: {
      type: DataTypes.TEXT
    },
    lessons_learned: {
      type: DataTypes.TEXT
    },
    total_money_raised: {
      type: DataTypes.DECIMAL(10, 2)
    },
    money_used: {
      type: DataTypes.DECIMAL(10, 2)
    },
    usage_details: {
      type: DataTypes.TEXT
    },
    pending_budget: {
      type: DataTypes.DECIMAL(10, 2)
    },
    positive_comments: {
      type: DataTypes.INTEGER,
      defaultValue: 0
    },
    next_mobilization_requests: {
      type: DataTypes.INTEGER,
      defaultValue: 0
    }
  }, {
    tableName: 'mobilization_post_reports',
    underscored: true,
    timestamps: true
  });

  return MobilizationPostReport;
};
