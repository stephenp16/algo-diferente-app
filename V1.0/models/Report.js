module.exports = (sequelize, DataTypes) => {
  const Report = sequelize.define('Report', {
    id: {
      type: DataTypes.CHAR(36),
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4
    },
    citizen_id: {
      type: DataTypes.CHAR(36)
    },
    reporter_email: {
      type: DataTypes.STRING(255)
    },
    category: {
      type: DataTypes.STRING(100),
      allowNull: false
    },
    subcategory: {
      type: DataTypes.STRING(100)
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: false
    },
    location: {
      type: DataTypes.JSON,
      allowNull: false
    },
    province: {
      type: DataTypes.STRING(100),
      allowNull: false
    },
    administrative_zone: {
      type: DataTypes.STRING(100)
    },
    approximate_address: {
      type: DataTypes.STRING(255)
    },
    photos: {
      type: DataTypes.JSON,
      defaultValue: []
    },
    documents: {
      type: DataTypes.JSON,
      defaultValue: []
    },
    destination_institution_id: {
      type: DataTypes.CHAR(36)
    },
    institution_name: {
      type: DataTypes.STRING(255)
    },
    status: {
      type: DataTypes.STRING(50),
      defaultValue: 'CREATED',
      validate: {
        isIn: [['CREATED', 'SENT', 'IN_PROGRESS', 'RESOLVED', 'REJECTED']]
      }
    },
    priority: {
      type: DataTypes.STRING(50),
      defaultValue: 'NORMAL'
    },
    report_date: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW
    },
    institution_send_date: {
      type: DataTypes.DATE
    },
    resolution_date: {
      type: DataTypes.DATE
    },
    resolution_note: {
      type: DataTypes.TEXT
    },
    resolved_by_user_id: {
      type: DataTypes.CHAR(36)
    },
    seen_by_institution: {
      type: DataTypes.BOOLEAN,
      defaultValue: false
    },
    notifications_sent: {
      type: DataTypes.INTEGER,
      defaultValue: 0
    },
    report_ip: {
      type: DataTypes.STRING(45)
    },
    device_hash: {
      type: DataTypes.STRING(256)
    }
  }, {
    tableName: 'reports',
    underscored: true,
    timestamps: true,
    indexes: [
      { fields: ['citizen_id'] },
      { fields: ['category'] },
      { fields: ['status'] },
      { fields: ['province'] },
      { fields: ['destination_institution_id'] },
      { fields: ['report_date'] },
      { fields: ['resolved_by_user_id'] }
    ]
  });

  return Report;
};
