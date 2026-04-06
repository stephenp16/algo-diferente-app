module.exports = (sequelize, DataTypes) => {
  const SocialInfluencer = sequelize.define('SocialInfluencer', {
    id: {
      type: DataTypes.CHAR(36),
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4
    },
    citizen_id: {
      type: DataTypes.CHAR(36),
      allowNull: false,
      unique: true
    },
    total_shares: {
      type: DataTypes.INTEGER,
      defaultValue: 0
    },
    total_conversions: {
      type: DataTypes.INTEGER,
      defaultValue: 0
    },
    conversion_rate: {
      type: DataTypes.DECIMAL(5, 4)
    },
    influencer_score: {
      type: DataTypes.DECIMAL(5, 2)
    },
    level: {
      type: DataTypes.STRING(50)
    },
    accumulated_points: {
      type: DataTypes.DECIMAL(10, 2),
      defaultValue: 0
    },
    available_money: {
      type: DataTypes.DECIMAL(10, 2),
      defaultValue: 0
    },
    badges: {
      type: DataTypes.JSON,
      defaultValue: []
    }
  }, {
    tableName: 'social_influencers',
    underscored: true,
    timestamps: true,
    indexes: [
      { fields: ['citizen_id'] },
      { fields: ['level'] },
      { fields: ['influencer_score'] }
    ]
  });

  return SocialInfluencer;
};
