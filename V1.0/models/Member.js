/**
 * Member: afiliado del Partido Esperanza Democratica (PED).
 *
 * Vive en la DB de Algo Diferente, no en la del padron-api.
 * Se enlaza con el padron por cedula (denormalizada) y con Citizen por FK.
 * Almacena snapshots de los IDs JCE al momento del registro -- nunca duplica nombres ni
 * datos personales del padron, esos siempre se consultan via padron-api.
 */
module.exports = (sequelize, DataTypes) => {
  const Member = sequelize.define('Member', {
    id: {
      type: DataTypes.CHAR(36),
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4,
    },
    citizen_id: {
      type: DataTypes.CHAR(36),
      allowNull: false,
      unique: true,
      comment: 'FK a citizens.id (un Citizen tiene a lo mas un Member)',
    },
    cedula: {
      type: DataTypes.STRING(20),
      allowNull: false,
      unique: true,
      comment: 'Denormalizado desde citizens.cedula para queries rapidas',
    },
    phone_number: {
      type: DataTypes.STRING(20),
      allowNull: false,
    },
    email: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    registered_from_country: {
      type: DataTypes.STRING(100),
      allowNull: true,
    },
    registered_from_platform: {
      type: DataTypes.ENUM('mobile_app', 'web_spa', 'admin'),
      allowNull: false,
      defaultValue: 'mobile_app',
    },
    wants_to_be_delegate: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
    },
    is_substitute: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
    },
    is_confirmed: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
    },
    confirmed_by_user_id: {
      type: DataTypes.CHAR(36),
      allowNull: true,
    },
    confirmed_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },

    // Residencia
    residence_country: { type: DataTypes.STRING(100), allowNull: true },
    residence_province: { type: DataTypes.STRING(100), allowNull: true },
    residence_municipality: { type: DataTypes.STRING(100), allowNull: true },
    residence_sector: { type: DataTypes.STRING(100), allowNull: true },
    residence_address: { type: DataTypes.STRING(255), allowNull: true },
    residence_postal_code: { type: DataTypes.STRING(20), allowNull: true },

    // Snapshot del padron al momento del registro (solo IDs, no datos personales)
    padron_province_jce_id: { type: DataTypes.INTEGER, allowNull: true },
    padron_municipality_jce_id: { type: DataTypes.INTEGER, allowNull: true },
    padron_college_jce_id: { type: DataTypes.INTEGER, allowNull: true },

    // Legal (Ley 172-13)
    terms_accepted_at: {
      type: DataTypes.DATE,
      allowNull: false,
    },
    privacy_accepted_at: {
      type: DataTypes.DATE,
      allowNull: false,
    },
    terms_version: {
      type: DataTypes.STRING(20),
      allowNull: true,
    },
    privacy_version: {
      type: DataTypes.STRING(20),
      allowNull: true,
    },

    // Audit
    registration_ip: { type: DataTypes.STRING(45), allowNull: true },
    registration_user_agent: { type: DataTypes.STRING(500), allowNull: true },

    // Soft delete / unregister
    active: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
      allowNull: false,
    },
    unregistered_at: { type: DataTypes.DATE, allowNull: true },
    unregister_reason: { type: DataTypes.STRING(500), allowNull: true },
  }, {
    tableName: 'members',
    timestamps: true,
    underscored: true,
    indexes: [
      { fields: ['cedula'], unique: true },
      { fields: ['citizen_id'], unique: true },
      { fields: ['active'] },
      { fields: ['wants_to_be_delegate'] },
      { fields: ['is_confirmed'] },
      { fields: ['padron_province_jce_id'] },
      { fields: ['padron_college_jce_id'] },
    ],
  });

  return Member;
};
