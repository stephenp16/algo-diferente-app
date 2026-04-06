module.exports = (sequelize, DataTypes) => {
  const Notification = sequelize.define('Notification', {
    id: {
      type: DataTypes.CHAR(36),
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4
    },
    type: {
      type: DataTypes.STRING(50),
      validate: {
        isIn: [['EMAIL', 'SMS', 'PUSH', 'WEBHOOK']]
      }
    },
    subject: {
      type: DataTypes.STRING(255)
    },
    message: {
      type: DataTypes.TEXT
    },
    recipient: {
      type: DataTypes.STRING(255)
    },
    report_id: {
      type: DataTypes.CHAR(36)
    },
    citizen_id: {
      type: DataTypes.CHAR(36)
    },
    status: {
      type: DataTypes.STRING(50),
      defaultValue: 'PENDING'
    },
    attempts: {
      type: DataTypes.INTEGER,
      defaultValue: 0
    },
    next_attempt: {
      type: DataTypes.DATE
    },
    response: {
      type: DataTypes.STRING(1000)
    },
    sent_at: {
      type: DataTypes.DATE
    }
  }, {
    tableName: 'notifications',
    underscored: true,
    timestamps: true,
    indexes: [
      { fields: ['type'] },
      { fields: ['status'] },
      { fields: ['report_id'] },
      { fields: ['citizen_id'] },
      { fields: ['sent_at'] }
    ]
  });

  return Notification;
};
