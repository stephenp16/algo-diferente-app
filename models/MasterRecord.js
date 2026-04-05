module.exports = (sequelize, DataTypes) => {
  const MasterRecord = sequelize.define('MasterRecord', {
    id: {
      type: DataTypes.CHAR(36),
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true
    },
    entity_type: {
      type: DataTypes.STRING(100),
      allowNull: false
    },
    entity_id: {
      type: DataTypes.CHAR(36),
      allowNull: false
    },
    golden_record: {
      type: DataTypes.JSON
    },
    source_records: {
      type: DataTypes.JSON,
      defaultValue: []
    },
    quality_score: {
      type: DataTypes.DECIMAL(5, 2),
      defaultValue: 0
    },
    status: {
      type: DataTypes.STRING(50),
      defaultValue: 'ACTIVE'
    },
    last_merge_date: {
      type: DataTypes.DATE
    }
  }, {
    tableName: 'master_records',
    indexes: [
      { fields: ['entity_type', 'entity_id'] },
      { fields: ['status'] }
    ]
  });
  return MasterRecord;
};
