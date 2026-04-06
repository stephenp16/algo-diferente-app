module.exports = (sequelize, DataTypes) => {
  const SocialShare = sequelize.define('SocialShare', {
    id: {
      type: DataTypes.CHAR(36),
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4
    },
    content_type: {
      type: DataTypes.STRING(50),
      allowNull: false
    },
    content_id: {
      type: DataTypes.CHAR(36),
      allowNull: false
    },
    user_id: {
      type: DataTypes.CHAR(36),
      allowNull: false
    },
    platform: {
      type: DataTypes.STRING(50),
      allowNull: false
    },
    share_url: {
      type: DataTypes.STRING(500),
      allowNull: false
    },
    share_code: {
      type: DataTypes.STRING(50),
      unique: true
    },
    share_date: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW
    }
  }, {
    tableName: 'social_shares',
    underscored: true,
    timestamps: true,
    updatedAt: false,
    indexes: [
      { fields: ['user_id'] },
      { fields: ['content_type', 'content_id'] },
      { fields: ['platform'] },
      { fields: ['share_code'] }
    ]
  });

  return SocialShare;
};
