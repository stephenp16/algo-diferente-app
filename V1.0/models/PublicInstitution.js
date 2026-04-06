module.exports = (sequelize, DataTypes) => {
  const PublicInstitution = sequelize.define('PublicInstitution', {
    id: {
      type: DataTypes.CHAR(36),
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4
    },
    name: {
      type: DataTypes.STRING(255),
      allowNull: false
    },
    description: {
      type: DataTypes.TEXT
    },
    main_email: {
      type: DataTypes.STRING(255)
    },
    reports_email: {
      type: DataTypes.STRING(255)
    },
    phone: {
      type: DataTypes.STRING(20)
    },
    website: {
      type: DataTypes.STRING(255)
    },
    api_endpoint: {
      type: DataTypes.STRING(500)
    },
    api_key: {
      type: DataTypes.STRING(255)
    },
    send_method: {
      type: DataTypes.STRING(50),
      defaultValue: 'EMAIL'
    },
    responsible_categories: {
      type: DataTypes.JSON,
      defaultValue: []
    },
    responsible_name: {
      type: DataTypes.STRING(255)
    },
    responsible_email: {
      type: DataTypes.STRING(255)
    },
    responsible_phone: {
      type: DataTypes.STRING(20)
    },
    active: {
      type: DataTypes.BOOLEAN,
      defaultValue: true
    },
    requires_receipt_confirmation: {
      type: DataTypes.BOOLEAN,
      defaultValue: true
    },
    sla_response_hours: {
      type: DataTypes.INTEGER,
      defaultValue: 24
    }
  }, {
    tableName: 'public_institutions',
    underscored: true,
    timestamps: true,
    indexes: [
      { fields: ['name'] },
      { fields: ['active'] },
      { fields: ['send_method'] }
    ]
  });

  return PublicInstitution;
};
