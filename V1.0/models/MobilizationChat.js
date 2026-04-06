module.exports = (sequelize, DataTypes) => {
  const MobilizationChat = sequelize.define('MobilizationChat', {
    id: {
      type: DataTypes.CHAR(36),
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4
    },
    mobilization_id: {
      type: DataTypes.CHAR(36),
      allowNull: false
    },
    user_id: {
      type: DataTypes.CHAR(36),
      allowNull: false
    },
    message: {
      type: DataTypes.TEXT,
      allowNull: false
    },
    user_type: {
      type: DataTypes.STRING(50)
    },
    is_pinned: {
      type: DataTypes.BOOLEAN,
      defaultValue: false
    }
  }, {
    tableName: 'mobilization_chats',
    underscored: true,
    timestamps: true
  });

  return MobilizationChat;
};
