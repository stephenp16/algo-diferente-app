module.exports = (sequelize, DataTypes) => {
  const BiometricVerification = sequelize.define('BiometricVerification', {
    id: {
      type: DataTypes.CHAR(36),
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4
    },
    citizen_id: {
      type: DataTypes.CHAR(36),
      unique: true
    },
    document_type: {
      type: DataTypes.STRING(50),
      allowNull: false
    },
    document_number: {
      type: DataTypes.STRING(50)
    },
    document_hash: {
      type: DataTypes.STRING(512)
    },
    verification_status: {
      type: DataTypes.STRING(50),
      defaultValue: 'PENDING'
    },
    ocr_name: {
      type: DataTypes.STRING(255)
    },
    ocr_last_name: {
      type: DataTypes.STRING(255)
    },
    ocr_birth_date: {
      type: DataTypes.DATEONLY
    },
    ocr_photo_url: {
      type: DataTypes.STRING(500)
    },
    ocr_confidence: {
      type: DataTypes.DECIMAL(5, 4)
    },
    selfie_url: {
      type: DataTypes.STRING(500)
    },
    liveness_score: {
      type: DataTypes.DECIMAL(5, 4)
    },
    face_match_score: {
      type: DataTypes.DECIMAL(5, 4)
    },
    biometric_embedding_encrypted: {
      type: DataTypes.TEXT
    },
    encryption_key_id: {
      type: DataTypes.STRING(100)
    },
    bdn_verified: {
      type: DataTypes.BOOLEAN,
      defaultValue: false
    },
    bdn_response: {
      type: DataTypes.JSON
    },
    verifier_user_id: {
      type: DataTypes.CHAR(36)
    },
    rejection_notes: {
      type: DataTypes.TEXT
    },
    verified_at: {
      type: DataTypes.DATE
    }
  }, {
    tableName: 'biometric_verifications',
    underscored: true,
    timestamps: true,
    indexes: [
      { fields: ['citizen_id'] },
      { fields: ['verification_status'] },
      { fields: ['document_type'] },
      { fields: ['document_number'] }
    ]
  });

  return BiometricVerification;
};
