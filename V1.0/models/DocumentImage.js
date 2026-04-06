module.exports = (sequelize, DataTypes) => {
  const DocumentImage = sequelize.define('DocumentImage', {
    id: {
      type: DataTypes.CHAR(36),
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4
    },
    verification_id: {
      type: DataTypes.CHAR(36),
      allowNull: false
    },
    type: {
      type: DataTypes.STRING(50)
    },
    file_path: {
      type: DataTypes.STRING(500)
    },
    file_url: {
      type: DataTypes.STRING(500)
    },
    size_bytes: {
      type: DataTypes.BIGINT
    },
    mime_type: {
      type: DataTypes.STRING(50)
    },
    encrypted: {
      type: DataTypes.BOOLEAN,
      defaultValue: true
    },
    expires_at: {
      type: DataTypes.DATE
    }
  }, {
    tableName: 'document_images',
    underscored: true,
    timestamps: true,
    indexes: [
      { fields: ['verification_id'] },
      { fields: ['type'] }
    ]
  });

  return DocumentImage;
};
