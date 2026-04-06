module.exports = (sequelize, DataTypes) => {
  const DataPipeline = sequelize.define('DataPipeline', {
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
    source_type: {
      type: DataTypes.STRING(100)
    },
    source_config: {
      type: DataTypes.JSON
    },
    destination_type: {
      type: DataTypes.STRING(100)
    },
    destination_config: {
      type: DataTypes.JSON
    },
    schedule_cron: {
      type: DataTypes.STRING(100)
    },
    status: {
      type: DataTypes.STRING(50),
      defaultValue: 'ACTIVE'
    },
    last_run: {
      type: DataTypes.DATE
    },
    last_run_status: {
      type: DataTypes.STRING(50)
    },
    records_processed: {
      type: DataTypes.INTEGER,
      defaultValue: 0
    },
    error_count: {
      type: DataTypes.INTEGER,
      defaultValue: 0
    }
  }, {
    tableName: 'data_pipelines',
    underscored: true,
    timestamps: true
  });

  return DataPipeline;
};
