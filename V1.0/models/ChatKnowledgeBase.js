module.exports = (sequelize, DataTypes) => {
  const ChatKnowledgeBase = sequelize.define('ChatKnowledgeBase', {
    id: {
      type: DataTypes.CHAR(36),
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4
    },
    category: {
      type: DataTypes.STRING(100),
      allowNull: false
    },
    subcategory: {
      type: DataTypes.STRING(100)
    },
    canonical_question: {
      type: DataTypes.TEXT,
      allowNull: false
    },
    response_template: {
      type: DataTypes.TEXT,
      allowNull: false
    },
    question_examples: {
      type: DataTypes.JSON
    },
    keywords: {
      type: DataTypes.JSON
    },
    embedding_vector: {
      type: DataTypes.JSON
    },
    version: {
      type: DataTypes.INTEGER,
      defaultValue: 1
    },
    active: {
      type: DataTypes.BOOLEAN,
      defaultValue: true
    },
    created_by: {
      type: DataTypes.CHAR(36)
    },
    last_review_date: {
      type: DataTypes.DATEONLY
    },
    reviewer_id: {
      type: DataTypes.CHAR(36)
    }
  }, {
    tableName: 'chat_knowledge_base',
    underscored: true,
    timestamps: true
  });

  return ChatKnowledgeBase;
};
