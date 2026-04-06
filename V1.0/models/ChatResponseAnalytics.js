module.exports = (sequelize, DataTypes) => {
  const ChatResponseAnalytics = sequelize.define('ChatResponseAnalytics', {
    id: {
      type: DataTypes.CHAR(36),
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4
    },
    response_template_id: {
      type: DataTypes.STRING(500),
      allowNull: false,
      unique: true
    },
    times_used: {
      type: DataTypes.INTEGER,
      defaultValue: 0
    },
    avg_satisfaction: {
      type: DataTypes.DECIMAL(5, 4)
    },
    total_subsequent_escalations: {
      type: DataTypes.INTEGER,
      defaultValue: 0
    },
    avg_response_time_ms: {
      type: DataTypes.DECIMAL(10, 2)
    },
    avg_tokens_response: {
      type: DataTypes.DECIMAL(10, 2)
    },
    last_used_date: {
      type: DataTypes.DATEONLY
    }
  }, {
    tableName: 'chat_response_analytics',
    underscored: true,
    timestamps: true
  });

  return ChatResponseAnalytics;
};
