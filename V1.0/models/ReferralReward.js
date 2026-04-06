module.exports = (sequelize, DataTypes) => {
  const ReferralReward = sequelize.define('ReferralReward', {
    id: {
      type: DataTypes.CHAR(36),
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4
    },
    referrer_id: {
      type: DataTypes.CHAR(36),
      allowNull: false
    },
    referred_id: {
      type: DataTypes.CHAR(36),
      allowNull: false
    },
    reward_type: {
      type: DataTypes.STRING(50)
    },
    amount: {
      type: DataTypes.DECIMAL(10, 2)
    },
    description: {
      type: DataTypes.STRING(255)
    },
    status: {
      type: DataTypes.STRING(50),
      defaultValue: 'PENDING'
    },
    completion_date: {
      type: DataTypes.DATEONLY
    }
  }, {
    tableName: 'referral_rewards',
    underscored: true,
    timestamps: true,
    indexes: [
      {
        unique: true,
        fields: ['referrer_id', 'referred_id']
      }
    ]
  });

  return ReferralReward;
};
