module.exports = (sequelize, DataTypes) => {
  const LandingPage = sequelize.define('LandingPage', {
    id: {
      type: DataTypes.CHAR(36),
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4
    },
    slug: {
      type: DataTypes.STRING(255),
      allowNull: false,
      unique: true
    },
    title: {
      type: DataTypes.STRING(255)
    },
    description: {
      type: DataTypes.TEXT
    },
    partner_id: {
      type: DataTypes.CHAR(36),
      allowNull: false
    },
    logo_url: {
      type: DataTypes.STRING(500)
    },
    primary_color: {
      type: DataTypes.STRING(7)
    },
    secondary_color: {
      type: DataTypes.STRING(7)
    },
    background_url: {
      type: DataTypes.STRING(500)
    },
    welcome_text: {
      type: DataTypes.TEXT
    },
    additional_questions: {
      type: DataTypes.JSON,
      defaultValue: {}
    },
    active: {
      type: DataTypes.BOOLEAN,
      defaultValue: true
    },
    requires_email: {
      type: DataTypes.BOOLEAN,
      defaultValue: true
    },
    phone_required: {
      type: DataTypes.BOOLEAN,
      defaultValue: false
    },
    location_required: {
      type: DataTypes.BOOLEAN,
      defaultValue: false
    },
    total_visits: {
      type: DataTypes.INTEGER,
      defaultValue: 0
    },
    total_registrations: {
      type: DataTypes.INTEGER,
      defaultValue: 0
    },
    conversion_rate: {
      type: DataTypes.DECIMAL(5, 2),
      defaultValue: 0
    }
  }, {
    tableName: 'landing_pages',
    underscored: true,
    timestamps: true,
    indexes: [
      { fields: ['slug'] },
      { fields: ['partner_id'] },
      { fields: ['active'] }
    ]
  });

  return LandingPage;
};
