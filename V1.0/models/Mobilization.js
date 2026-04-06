module.exports = (sequelize, DataTypes) => {
  const Mobilization = sequelize.define('Mobilization', {
    id: {
      type: DataTypes.CHAR(36),
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4
    },
    title: {
      type: DataTypes.STRING(255),
      allowNull: false
    },
    description: {
      type: DataTypes.TEXT
    },
    slug: {
      type: DataTypes.STRING(255),
      unique: true
    },
    cause_category: {
      type: DataTypes.STRING(100),
      allowNull: false
    },
    creator_id: {
      type: DataTypes.CHAR(36),
      allowNull: false
    },
    creator_type: {
      type: DataTypes.STRING(50)
    },
    manifesto_url: {
      type: DataTypes.STRING(500)
    },
    image_urls: {
      type: DataTypes.JSON,
      defaultValue: []
    },
    video_url: {
      type: DataTypes.STRING(500)
    },
    mobilization_date: {
      type: DataTypes.DATEONLY,
      allowNull: false
    },
    start_time: {
      type: DataTypes.TIME
    },
    estimated_duration_hours: {
      type: DataTypes.DECIMAL(4, 2)
    },
    location: {
      type: DataTypes.JSON,
      allowNull: false
    },
    full_address: {
      type: DataTypes.TEXT,
      allowNull: false
    },
    province: {
      type: DataTypes.STRING(100)
    },
    geographic_zone: {
      type: DataTypes.STRING(100)
    },
    geofence_radius_meters: {
      type: DataTypes.INTEGER,
      defaultValue: 500
    },
    attendance_goal: {
      type: DataTypes.INTEGER
    },
    needed_budget: {
      type: DataTypes.DECIMAL(10, 2)
    },
    raised_budget: {
      type: DataTypes.DECIMAL(10, 2),
      defaultValue: 0
    },
    status: {
      type: DataTypes.STRING(50),
      defaultValue: 'PENDING_PROPOSAL'
    },
    approval_date: {
      type: DataTypes.DATEONLY
    },
    approved_by: {
      type: DataTypes.CHAR(36)
    },
    rejection_notes: {
      type: DataTypes.TEXT
    },
    confirmed_attendance: {
      type: DataTypes.INTEGER,
      defaultValue: 0
    },
    actual_attendees: {
      type: DataTypes.INTEGER,
      defaultValue: 0
    },
    donor_count: {
      type: DataTypes.INTEGER,
      defaultValue: 0
    },
    requires_biometric: {
      type: DataTypes.BOOLEAN,
      defaultValue: false
    },
    allows_anonymous: {
      type: DataTypes.BOOLEAN,
      defaultValue: true
    },
    public_visible: {
      type: DataTypes.BOOLEAN,
      defaultValue: true
    },
    active: {
      type: DataTypes.BOOLEAN,
      defaultValue: true
    }
  }, {
    tableName: 'mobilizations',
    underscored: true,
    timestamps: true
  });

  return Mobilization;
};
