module.exports = (sequelize, DataTypes) => {
  const PadronMunicipality = sequelize.define(
    'PadronMunicipality',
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
      province_jce_id: {
        type: DataTypes.INTEGER,
        allowNull: false,
      },
      parent_municipality_jce_id: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      is_municipal_district: {
        type: DataTypes.BOOLEAN,
        defaultValue: false,
        allowNull: false,
      },
      reg_id: {
        type: DataTypes.UUID,
        allowNull: true,
      },
      source_hash: {
        type: DataTypes.STRING(64),
        allowNull: true,
      },
      imported_at: {
        type: DataTypes.DATE,
        allowNull: true,
      },
      deleted_at: {
        type: DataTypes.DATE,
        allowNull: true,
      },
    },
    {
      tableName: 'padron_municipalities',
      underscored: true,
      timestamps: true,
      indexes: [
        { fields: ['province_jce_id'] },
        { fields: ['parent_municipality_jce_id'] },
        { fields: ['name'] },
      ],
    }
  );

  return PadronMunicipality;
};
