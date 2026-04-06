module.exports = (sequelize, DataTypes) => {
  const Permission = sequelize.define('Permission', {
    id: {
      type: DataTypes.CHAR(36),
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4
    },
    name: {
      type: DataTypes.STRING(255),
      allowNull: false,
      unique: true
    },
    description: {
      type: DataTypes.TEXT
    },
    module: {
      type: DataTypes.STRING(100)
    },
    action: {
      type: DataTypes.STRING(50)
    }
  }, {
    tableName: 'permissions',
    underscored: true,
    timestamps: true,
    updatedAt: false
  });

  return Permission;
};
