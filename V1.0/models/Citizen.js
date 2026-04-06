module.exports = (sequelize, DataTypes) => {
  const Citizen = sequelize.define('Citizen', {
    id: {
      type: DataTypes.CHAR(36),
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4
    },
    cedula: {
      type: DataTypes.STRING(20),
      allowNull: false,
      unique: true
    },
    full_name: {
      type: DataTypes.STRING(255),
      allowNull: false
    },
    last_name: {
      type: DataTypes.STRING(255),
      allowNull: false
    },
    email: {
      type: DataTypes.STRING(255),
      unique: true
    },
    phone: {
      type: DataTypes.STRING(20)
    },
    birth_date: {
      type: DataTypes.DATEONLY
    },
    gender: {
      type: DataTypes.STRING(20)
    },
    location: {
      type: DataTypes.JSON,
      comment: '{lat, lng}'
    },
    province: {
      type: DataTypes.STRING(100)
    },
    administrative_zone: {
      type: DataTypes.STRING(100)
    },
    neighborhood: {
      type: DataTypes.STRING(100)
    },
    full_address: {
      type: DataTypes.TEXT
    },
    additional_data: {
      type: DataTypes.JSON,
      defaultValue: {}
    },
    registration_source: {
      type: DataTypes.STRING(255)
    },
    registration_ip: {
      type: DataTypes.STRING(45)
    },
    device_hash: {
      type: DataTypes.STRING(256)
    },
    active: {
      type: DataTypes.BOOLEAN,
      defaultValue: true
    },
    data_consent: {
      type: DataTypes.BOOLEAN,
      defaultValue: false
    },
    consent_date: {
      type: DataTypes.DATE
    }
  }, {
    tableName: 'citizens',
    underscored: true,
    timestamps: true,
    indexes: [
      { fields: ['cedula'] },
      { fields: ['email'] },
      { fields: ['province'] },
      { fields: ['administrative_zone'] },
      { fields: ['active'] }
    ]
  });

  return Citizen;
};
