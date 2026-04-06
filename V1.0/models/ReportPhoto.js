module.exports = (sequelize, DataTypes) => {
  const ReportPhoto = sequelize.define('ReportPhoto', {
    id: {
      type: DataTypes.CHAR(36),
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4
    },
    report_id: {
      type: DataTypes.CHAR(36),
      allowNull: false
    },
    file_path: {
      type: DataTypes.STRING(500)
    },
    file_url: {
      type: DataTypes.STRING(500)
    },
    original_name: {
      type: DataTypes.STRING(255)
    },
    size_bytes: {
      type: DataTypes.BIGINT
    },
    mime_type: {
      type: DataTypes.STRING(50)
    },
    width_px: {
      type: DataTypes.INTEGER
    },
    height_px: {
      type: DataTypes.INTEGER
    },
    compressed: {
      type: DataTypes.BOOLEAN,
      defaultValue: false
    },
    thumbnail_url: {
      type: DataTypes.STRING(500)
    },
    uploaded_by: {
      type: DataTypes.CHAR(36)
    }
  }, {
    tableName: 'report_photos',
    underscored: true,
    timestamps: true,
    indexes: [
      { fields: ['report_id'] },
      { fields: ['uploaded_by'] }
    ]
  });

  return ReportPhoto;
};
