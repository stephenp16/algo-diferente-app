module.exports = (sequelize, DataTypes) => {
  const DuplicateGroup = sequelize.define('DuplicateGroup', {
    id: {
      type: DataTypes.CHAR(36),
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true
    },
    entity_type: {
      type: DataTypes.STRING(100),
      allowNull: false
    },
    member_ids: {
      type: DataTypes.JSON,
      defaultValue: []
    },
    match_score: {
      type: DataTypes.DECIMAL(5, 4)
    },
    status: {
      type: DataTypes.STRING(50),
      defaultValue: 'PENDING'
    },
    resolved_by: {
      type: DataTypes.CHAR(36)
    },
    resolution_date: {
      type: DataTypes.DATE
    },
    resolution_action: {
      type: DataTypes.STRING(50)
    }
  }, {
    tableName: 'duplicate_groups',
    indexes: [
      { fields: ['entity_type'] },
      { fields: ['status'] }
    ]
  });
  return DuplicateGroup;
};
