module.exports = (sequelize, DataTypes) => {
  const MobilizationAttendance = sequelize.define('MobilizationAttendance', {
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
      type: DataTypes.CHAR(36)
    },
    confirmation_type: {
      type: DataTypes.STRING(50)
    },
    confirmation_date: {
      type: DataTypes.DATEONLY,
      defaultValue: DataTypes.NOW
    },
    qr_scanned: {
      type: DataTypes.BOOLEAN,
      defaultValue: false
    },
    qr_scan_date: {
      type: DataTypes.DATEONLY
    },
    event_location: {
      type: DataTypes.JSON
    },
    checkin_timestamp: {
      type: DataTypes.DATEONLY
    },
    checkin_method: {
      type: DataTypes.STRING(50)
    },
    confirmation_ip: {
      type: DataTypes.STRING(45)
    },
    device_hash: {
      type: DataTypes.STRING(256)
    }
  }, {
    tableName: 'mobilization_attendances',
    underscored: true,
    timestamps: true,
    indexes: [
      {
        unique: true,
        fields: ['mobilization_id', 'citizen_id']
      }
    ]
  });

  return MobilizationAttendance;
};
