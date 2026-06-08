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
    },
    // FEEDBACK USUARIO: 3 modos de landing
    // - 'template' (default): usa welcome_text/colors/etc del backoffice (modo original)
    // - 'custom_html': el usuario sube/pega un HTML completo que se sirve tal cual
    // - 'external_url': landing alojada externamente, se hace redirect 302
    landing_type: {
      type: DataTypes.ENUM('template', 'custom_html', 'external_url'),
      defaultValue: 'template',
      allowNull: false
    },
    custom_html: {
      type: DataTypes.TEXT('long'), // hasta 4GB - suficiente para landings completas
      allowNull: true
    },
    external_url: {
      type: DataTypes.STRING(2048),
      allowNull: true
    },
    // Landing externo con mapeo de campos. Define que campos del form externo
    // ESCRIBEN al sistema y cuales PRESENTAN datos de consulta en el landing.
    // Formato: { write: [{system_field, external_name, required}],
    //            present: [{source, target}] }   (ver DISENO_LANDING_EXTERNO.md)
    field_mapping: {
      type: DataTypes.JSON,
      allowNull: true,
      defaultValue: null
    },
    // Dominios externos permitidos para CORS por-landing (array de origins exactos,
    // ej: ["https://mi-landing.webflow.io"]). Sin esto el snippet no puede llamar al API.
    allowed_origins: {
      type: DataTypes.JSON,
      allowNull: true,
      defaultValue: null
    }
  }, {
    tableName: 'landing_pages',
    underscored: true,
    timestamps: true,
    indexes: [
      { fields: ['slug'] },
      { fields: ['partner_id'] },
      { fields: ['active'] },
      { fields: ['landing_type'] }
    ]
  });

  return LandingPage;
};
