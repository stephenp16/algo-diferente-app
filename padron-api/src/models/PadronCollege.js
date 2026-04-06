module.exports = (sequelize, DataTypes) => {
  const PadronCollege = sequelize.define(
    'PadronCollege',
    {
      jce_id: {
        type: DataTypes.INTEGER,
        primaryKey: true,
        allowNull: false,
      },
      jce_code: {
        type: DataTypes.STRING(191),
        allowNull: true,
      },
      jce_description: {
        type: DataTypes.STRING(191),
        allowNull: true,
      },
      enclosure_jce_id: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      enclosure_jce_code: {
        type: DataTypes.STRING(191),
        allowNull: true,
      },
      enclosure_jce_description: {
        type: DataTypes.STRING(191),
        allowNull: true,
      },
      enclosure_jce_address: {
        type: DataTypes.STRING(500),
        allowNull: true,
      },
      circunscription_jce_id: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      circunscription_jce_code: {
        type: DataTypes.STRING(191),
        allowNull: true,
      },
      circunscription_jce_description: {
        type: DataTypes.STRING(191),
        allowNull: true,
      },
      province_jce_id: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      province_jce_description: {
        type: DataTypes.STRING(191),
        allowNull: true,
      },
      municipality_jce_id: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      municipality_jce_description: {
        type: DataTypes.STRING(191),
        allowNull: true,
      },
      voters_count: {
        type: DataTypes.INTEGER,
        defaultValue: 0,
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
      tableName: 'padron_colleges',
      underscored: true,
      timestamps: true,
      indexes: [
        { fields: ['province_jce_id'] },
        { fields: ['municipality_jce_id'] },
        { fields: ['enclosure_jce_id'] },
      ],
    }
  );

  return PadronCollege;
};
