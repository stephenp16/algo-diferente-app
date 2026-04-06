module.exports = (sequelize, DataTypes) => {
  const MobilizationInterested = sequelize.define('MobilizationInterested', {
    id: {
      type: DataTypes.CHAR(36),
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4
    },
    mobilization_id: {
      type: DataTypes.CHAR(36),
      allowNull: false
    },
    citizen_id: {
      type: DataTypes.CHAR(36),
      allowNull: false
    },
    marked_date: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW
    },
    notification_sent: {
      type: DataTypes.BOOLEAN,
      defaultValue: false
    }
  }, {
    tableName: 'mobilization_interested',
    underscored: true,
    timestamps: true,
    updatedAt: false,
    indexes: [
      {
        unique: true,
        fields: ['mobilization_id', 'citizen_id']
      }
    ]
  });

  return MobilizationInterested;
};
