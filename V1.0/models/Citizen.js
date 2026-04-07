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
    // Phase 3: redes sociales como JSON estructurado
    social_media: {
      type: DataTypes.JSON,
      defaultValue: {}
      // Esquema: {facebook, instagram, tiktok, x, whatsapp, linkedin, youtube}
    },
    // Phase 4: estado de la verificacion biometrica del ciudadano
    biometric_status: {
      type: DataTypes.ENUM('NONE', 'PENDING', 'VERIFIED', 'REJECTED'),
      defaultValue: 'NONE'
    },
    biometric_verification_id: {
      type: DataTypes.CHAR(36),
      allowNull: true
    },
    // Origen del registro (para exportacion y trazabilidad)
    registration_source: {
      type: DataTypes.STRING(64),
      defaultValue: 'unknown'
      // Valores: 'admin_create' | 'public_landing' | 'partner_landing' | 'mobile_app'
      //          | 'bulk_import' | 'self_register' | 'unknown'
    },
    // Si vino de una landing page especifica de un partner, esto se popula
    source_landing_id: {
      type: DataTypes.CHAR(36),
      allowNull: true
      // FK virtual a landing_pages.id
    },
    source_landing_slug: {
      type: DataTypes.STRING(255),
      allowNull: true
      // Snapshot del slug al momento del registro (por si la landing se borra/renombra)
    },
    source_partner_id: {
      type: DataTypes.CHAR(36),
      allowNull: true
      // FK virtual a partners.id - permite "dame todos los ciudadanos del partner X"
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
      { fields: ['active'] },
      { fields: ['registration_source'] },
      { fields: ['source_partner_id'] },
      { fields: ['source_landing_id'] }
    ]
  });

  return Citizen;
};
