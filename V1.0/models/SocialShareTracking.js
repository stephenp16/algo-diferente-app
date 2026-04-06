module.exports = (sequelize, DataTypes) => {
  const SocialShareTracking = sequelize.define('SocialShareTracking', {
    id: {
      type: DataTypes.CHAR(36),
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4
    },
    share_id: {
      type: DataTypes.CHAR(36),
      allowNull: false
    },
    click_ip: {
      type: DataTypes.STRING(45)
    },
    click_device_hash: {
      type: DataTypes.STRING(256)
    },
    click_timestamp: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW
    },
    click_user_agent: {
      type: DataTypes.STRING(500)
    },
    conversion_type: {
      type: DataTypes.STRING(50)
    },
    referral_citizen_id: {
      type: DataTypes.CHAR(36)
    },
    country: {
      type: DataTypes.STRING(100)
    },
    region: {
      type: DataTypes.STRING(100)
    }
  }, {
    tableName: 'social_share_tracking',
    underscored: true,
    timestamps: true,
    updatedAt: false,
    indexes: [
      { fields: ['share_id'] },
      { fields: ['referral_citizen_id'] },
      { fields: ['click_timestamp'] },
      { fields: ['conversion_type'] }
    ]
  });

  return SocialShareTracking;
};
