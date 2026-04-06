module.exports = (sequelize, DataTypes) => {
  const DataTransformation = sequelize.define('DataTransformation', {
    id: {
      type: DataTypes.CHAR(36),
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true
    },
    pipeline_id: {
      type: DataTypes.CHAR(36),
      allowNull: false
    },
    name: {
      type: DataTypes.STRING(255),
      allowNull: false
    },
    type: {
      type: DataTypes.STRING(50),
      allowNull: false
    },
    config: {
      type: DataTypes.JSON
    },
    execution_order: {
      type: DataTypes.INTEGER,
      defaultValue: 0
    },
    active: {
      type: DataTypes.BOOLEAN,
      defaultValue: true
    },
    last_run: {
      type: DataTypes.DATE
    },
    last_run_status: {
      type: DataTypes.STRING(50)
    }
  }, {
    tableName: 'data_transformations',
    indexes: [
      { fields: ['pipeline_id'] },
      { fields: ['type'] }
    ]
  });
  return DataTransformation;
};
