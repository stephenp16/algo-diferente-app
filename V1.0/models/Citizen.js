/**
 * Campos requeridos para que un ciudadano este "100% completo".
 * El porcentaje se calcula dividiendo los campos llenos entre el total.
 */
const COMPLETENESS_FIELDS = [
  'cedula',
  'full_name',
  'last_name',
  'birth_date',
  'gender',
  'province',
  'phone',
  'email',
  'full_address'
];

function computeCompleteness(citizenLike) {
  if (!citizenLike) return { percent: 0, missing: COMPLETENESS_FIELDS, is_complete: false };
  const missing = [];
  let filled = 0;
  for (const f of COMPLETENESS_FIELDS) {
    const v = citizenLike[f];
    if (v !== null && v !== undefined && String(v).trim() !== '') {
      filled++;
    } else {
      missing.push(f);
    }
  }
  const percent = Math.round((filled / COMPLETENESS_FIELDS.length) * 100);
  return { percent, missing, is_complete: percent === 100 };
}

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
    },
    // Porcentaje de completitud persistido (0-100). Se recalcula en hooks.
    completeness_percent: {
      type: DataTypes.TINYINT.UNSIGNED,
      defaultValue: 0
    },
    // Estado categorico: PENDING si <100, COMPLETE si =100
    completion_status: {
      type: DataTypes.ENUM('PENDING', 'COMPLETE'),
      defaultValue: 'PENDING'
    },
    // === Verificacion de registro (landing externo / no-padron) ===
    // verificado_padron: cedula hallada en el padron (auto-confirmado)
    // pendiente_revision: no estaba en padron -> capturada por imagen + OCR, espera admin
    // aprobado / rechazado: resuelto por un admin autorizado
    verification_status: {
      type: DataTypes.ENUM('verificado_padron', 'pendiente_revision', 'aprobado', 'rechazado'),
      allowNull: true,
      defaultValue: null
    },
    // Fotos de cedula (S3 privado) cuando el registro entra por imagen
    cedula_front_url: {
      type: DataTypes.STRING(500),
      allowNull: true
    },
    cedula_back_url: {
      type: DataTypes.STRING(500),
      allowNull: true
    },
    // Extraccion cruda del OCR (Textract) de la imagen de cedula
    ocr_data: {
      type: DataTypes.JSON,
      allowNull: true
    },
    // Auditoria de la revision del admin
    reviewed_by: {
      type: DataTypes.CHAR(36),
      allowNull: true
    },
    reviewed_at: {
      type: DataTypes.DATE,
      allowNull: true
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
      { fields: ['source_landing_id'] },
      { fields: ['completion_status'] },
      { fields: ['completeness_percent'] },
      { fields: ['verification_status'] }
    ],
    hooks: {
      beforeSave: (citizen) => {
        const { percent } = computeCompleteness(citizen.toJSON ? citizen.toJSON() : citizen);
        citizen.completeness_percent = percent;
        citizen.completion_status = percent === 100 ? 'COMPLETE' : 'PENDING';
      }
    }
  });

  // Helper exportado (tambien accesible via Citizen.computeCompleteness)
  Citizen.computeCompleteness = computeCompleteness;
  Citizen.COMPLETENESS_FIELDS = COMPLETENESS_FIELDS;

  return Citizen;
};
