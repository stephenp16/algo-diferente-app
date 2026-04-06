module.exports = (sequelize, DataTypes) => {
  const PadronProvince = sequelize.define(
    'PadronProvince',
    {
      jce_id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        allowNull: false,
      },
      name: {
        type: DataTypes.STRING(191),
        allowNull: false,
      },
      reg_id: {
        type: DataTypes.UUID,
        allowNull: true,
      },
      source_hash: {
        type: DataTypes.STRING(64),
        allowNull: true,
        comment: 'sha256 del dump del cual provino esta fila',
      },
      imported_at: {
        type: DataTypes.DATE,
        allowNull: true,
      },
      deleted_at: {
        type: DataTypes.DATE,
        allowNull: true,
        comment: 'soft delete cuando un dump posterior la quita del padron',
      },
    },
    {
      tableName: 'padron_provinces',
      underscored: true,
      timestamps: true,
      indexes: [{ fields: ['name'] }],
    }
  );

  return PadronProvince;
};
