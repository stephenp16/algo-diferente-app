module.exports = (sequelize, DataTypes) => {
  const PadronCitizen = sequelize.define(
    'PadronCitizen',
    {
      dni: {
        type: DataTypes.STRING(11),
        primaryKey: true,
        allowNull: false,
        validate: {
          is: /^\d{11}$/,
        },
      },
      names: {
        type: DataTypes.STRING(191),
        allowNull: false,
      },
      surname1: {
        type: DataTypes.STRING(191),
        allowNull: true,
      },
      surname2: {
        type: DataTypes.STRING(191),
        allowNull: true,
      },
      sex_type: {
        type: DataTypes.ENUM('male', 'female'),
        allowNull: true,
      },
      birth_date: {
        type: DataTypes.DATEONLY,
        allowNull: true,
      },
      province_jce_id: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      municipality_jce_id: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      college_jce_id: {
        type: DataTypes.INTEGER,
        allowNull: true,
      },
      college_origin_jce_id: {
        type: DataTypes.INTEGER,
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
        comment: 'soft delete cuando un dump posterior la quita del padron',
      },
    },
    {
      tableName: 'padron_citizens',
      underscored: true,
      timestamps: true,
      indexes: [
        { fields: ['province_jce_id'] },
        { fields: ['municipality_jce_id'] },
        { fields: ['college_jce_id'] },
        { fields: ['surname1'] },
      ],
    }
  );

  // Helpers de presentacion (no tocan la DB)
  PadronCitizen.prototype.getFirstName = function () {
    return this.names || '';
  };

  PadronCitizen.prototype.getLastName = function () {
    return [this.surname1, this.surname2].filter(Boolean).join(' ');
  };

  PadronCitizen.prototype.toPublicJSON = function () {
    const province = this.province ? { jce_id: this.province.jce_id, name: this.province.name } : null;
    const municipality = this.municipality
      ? { jce_id: this.municipality.jce_id, name: this.municipality.name }
      : null;
    const college = this.college
      ? {
          jce_id: this.college.jce_id,
          code: this.college.jce_code,
          description: this.college.jce_description,
          enclosure_address: this.college.enclosure_jce_address,
        }
      : null;
    return {
      dni: this.dni,
      first_name: this.getFirstName(),
      last_name: this.getLastName(),
      sex_type: this.sex_type,
      birth_date: this.birth_date,
      province,
      municipality,
      college,
    };
  };

  return PadronCitizen;
};
