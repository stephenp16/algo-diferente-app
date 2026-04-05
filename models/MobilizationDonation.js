module.exports = (sequelize, DataTypes) => {
  const MobilizationDonation = sequelize.define('MobilizationDonation', {
    id: {
      type: DataTypes.CHAR(36),
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4
    },
    mobilization_id: {
      type: DataTypes.CHAR(36),
      allowNull: false
    },
    donor_id: {
      type: DataTypes.CHAR(36)
    },
    amount: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: false
    },
    currency: {
      type: DataTypes.STRING(10),
      defaultValue: 'DOP'
    },
    payment_method: {
      type: DataTypes.STRING(50),
      allowNull: false
    },
    payment_provider: {
      type: DataTypes.STRING(100)
    },
    transaction_id: {
      type: DataTypes.STRING(255)
    },
    payment_status: {
      type: DataTypes.STRING(50),
      defaultValue: 'PENDING'
    },
    source_verified: {
      type: DataTypes.BOOLEAN,
      defaultValue: false
    },
    donation_ip: {
      type: DataTypes.STRING(45)
    },
    refund_requested: {
      type: DataTypes.BOOLEAN,
      defaultValue: false
    },
    refund_date: {
      type: DataTypes.DATEONLY
    },
    refund_reason: {
      type: DataTypes.TEXT
    },
    donation_date: {
      type: DataTypes.DATEONLY,
      defaultValue: DataTypes.NOW
    }
  }, {
    tableName: 'mobilization_donations',
    underscored: true,
    timestamps: true
  });

  return MobilizationDonation;
};
