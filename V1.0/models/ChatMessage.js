module.exports = (sequelize, DataTypes) => {
  const ChatMessage = sequelize.define('ChatMessage', {
    id: {
      type: DataTypes.CHAR(36),
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4
    },
    conversation_id: {
      type: DataTypes.CHAR(36),
      allowNull: false
    },
    type: {
      type: DataTypes.STRING(50),
      allowNull: false
    },
    message_text: {
      type: DataTypes.TEXT,
      allowNull: false
    },
    detected_intent: {
      type: DataTypes.STRING(100)
    },
    intent_confidence: {
      type: DataTypes.DECIMAL(5, 4)
    },
    response_template_id: {
      type: DataTypes.STRING(500)
    },
    response_type: {
      type: DataTypes.STRING(50)
    },
    tokens_input: {
      type: DataTypes.INTEGER
    },
    tokens_output: {
      type: DataTypes.INTEGER
    },
    timestamp: {
      type: DataTypes.DATEONLY,
      defaultValue: DataTypes.NOW
    }
  }, {
    tableName: 'chat_messages',
    underscored: true,
    timestamps: true,
    updatedAt: false
  });

  return ChatMessage;
};
