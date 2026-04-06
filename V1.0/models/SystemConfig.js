module.exports = (sequelize, DataTypes) => {
  const SystemConfig = sequelize.define('SystemConfig', {
    id: {
      type: DataTypes.CHAR(36),
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4
    },
    key: {
      type: DataTypes.STRING(255),
      allowNull: false,
      unique: true
    },
    value: {
      type: DataTypes.TEXT
    },
    type: {
      type: DataTypes.STRING(50),
      defaultValue: 'STRING'
    },
    description: {
      type: DataTypes.TEXT
    },
    editable: {
      type: DataTypes.BOOLEAN,
      defaultValue: true
    }
  }, {
    tableName: 'system_configs',
    underscored: true,
    timestamps: true
  });

  return SystemConfig;
};
