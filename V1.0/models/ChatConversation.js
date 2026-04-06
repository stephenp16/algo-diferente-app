module.exports = (sequelize, DataTypes) => {
  const ChatConversation = sequelize.define('ChatConversation', {
    id: {
      type: DataTypes.CHAR(36),
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4
    },
    citizen_id: {
      type: DataTypes.CHAR(36)
    },
    start_date: {
      type: DataTypes.DATEONLY,
      defaultValue: DataTypes.NOW
    },
    end_date: {
      type: DataTypes.DATEONLY
    },
    duration_minutes: {
      type: DataTypes.INTEGER
    },
    main_topic: {
      type: DataTypes.STRING(255)
    },
    platform: {
      type: DataTypes.STRING(50)
    },
    message_count: {
      type: DataTypes.INTEGER,
      defaultValue: 0
    },
    turn_count: {
      type: DataTypes.INTEGER,
      defaultValue: 0
    },
    user_satisfaction: {
      type: DataTypes.INTEGER
    },
    user_feedback: {
      type: DataTypes.TEXT
    },
    was_escalated: {
      type: DataTypes.BOOLEAN,
      defaultValue: false
    },
    support_ticket_id: {
      type: DataTypes.CHAR(36)
    }
  }, {
    tableName: 'chat_conversations',
    underscored: true,
    timestamps: true
  });

  return ChatConversation;
};
