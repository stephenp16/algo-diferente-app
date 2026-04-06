module.exports = (sequelize, DataTypes) => {
  const ChatEscalation = sequelize.define('ChatEscalation', {
    id: {
      type: DataTypes.CHAR(36),
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4
    },
    conversation_id: {
      type: DataTypes.CHAR(36),
      allowNull: false
    },
    escalation_reason: {
      type: DataTypes.STRING(255),
      allowNull: false
    },
    confidence_score: {
      type: DataTypes.DECIMAL(5, 4)
    },
    assigned_agent_id: {
      type: DataTypes.CHAR(36)
    },
    resolved_by_human: {
      type: DataTypes.BOOLEAN,
      defaultValue: false
    },
    resolution_notes: {
      type: DataTypes.TEXT
    },
    assignment_date: {
      type: DataTypes.DATEONLY,
      defaultValue: DataTypes.NOW
    },
    agent_assignment_date: {
      type: DataTypes.DATEONLY
    },
    resolution_date: {
      type: DataTypes.DATEONLY
    }
  }, {
    tableName: 'chat_escalations',
    underscored: true,
    timestamps: true
  });

  return ChatEscalation;
};
