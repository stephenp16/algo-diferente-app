module.exports = (sequelize, DataTypes) => {
  const Partner = sequelize.define('Partner', {
    id: {
      type: DataTypes.CHAR(36),
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4
    },
    company_name: {
      type: DataTypes.STRING(255),
      allowNull: false
    },
    description: {
      type: DataTypes.TEXT
    },
    type: {
      type: DataTypes.STRING(50),
      validate: {
        isIn: [['BUSINESS', 'NGO', 'PARTY', 'GOVERNMENT']]
      }
    },
    contact_email: {
      type: DataTypes.STRING(255),
      allowNull: false
    },
    phone: {
      type: DataTypes.STRING(20)
    },
    website: {
      type: DataTypes.STRING(255)
    },
    province: {
      type: DataTypes.STRING(100)
    },
    city: {
      type: DataTypes.STRING(100)
    },
    plan: {
      type: DataTypes.STRING(50),
      defaultValue: 'BASIC'
    },
    subscription_start_date: {
      type: DataTypes.DATE
    },
    subscription_end_date: {
      type: DataTypes.DATE
    },
    active: {
      type: DataTypes.BOOLEAN,
      defaultValue: true
    },
    max_landing_pages: {
      type: DataTypes.INTEGER,
      defaultValue: 1
    },
    max_surveys: {
      type: DataTypes.INTEGER,
      defaultValue: 10
    },
    can_export_data: {
      type: DataTypes.BOOLEAN,
      defaultValue: false
    },
    can_view_reports: {
      type: DataTypes.BOOLEAN,
      defaultValue: false
    },
    api_key: {
      type: DataTypes.STRING(255)
    }
  }, {
    tableName: 'partners',
    underscored: true,
    timestamps: true,
    indexes: [
      { fields: ['company_name'] },
      { fields: ['type'] },
      { fields: ['active'] },
      { fields: ['plan'] },
      { fields: ['province'] }
    ]
  });

  return Partner;
};
