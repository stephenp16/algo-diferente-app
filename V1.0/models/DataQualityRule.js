module.exports = (sequelize, DataTypes) => {
  const DataQualityRule = sequelize.define('DataQualityRule', {
    id: {
      type: DataTypes.CHAR(36),
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4
    },
    name: {
      type: DataTypes.STRING(255),
      allowNull: false
    },
    description: {
      type: DataTypes.TEXT
    },
    entity_type: {
      type: DataTypes.STRING(100)
    },
    field_name: {
      type: DataTypes.STRING(255)
    },
    rule_type: {
      type: DataTypes.STRING(50)
    },
    rule_config: {
      type: DataTypes.JSON
    },
    severity: {
      type: DataTypes.STRING(50),
      defaultValue: 'WARNING'
    },
    active: {
      type: DataTypes.BOOLEAN,
      defaultValue: true
    },
    last_run: {
      type: DataTypes.DATE
    },
    violations_count: {
      type: DataTypes.INTEGER,
      defaultValue: 0
    }
  }, {
    tableName: 'data_quality_rules',
    underscored: true,
    timestamps: true
  });

  return DataQualityRule;
};
