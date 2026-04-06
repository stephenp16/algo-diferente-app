module.exports = (sequelize, DataTypes) => {
  const SurveyResponse = sequelize.define('SurveyResponse', {
    id: {
      type: DataTypes.CHAR(36),
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4
    },
    survey_id: {
      type: DataTypes.CHAR(36),
      allowNull: false
    },
    citizen_id: {
      type: DataTypes.CHAR(36)
    },
    responses: {
      type: DataTypes.JSON,
      allowNull: false
    },
    response_date: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW
    },
    response_ip: {
      type: DataTypes.STRING(45)
    },
    device_hash: {
      type: DataTypes.STRING(256)
    },
    response_time_seconds: {
      type: DataTypes.INTEGER
    },
    completed: {
      type: DataTypes.BOOLEAN,
      defaultValue: true
    }
  }, {
    tableName: 'survey_responses',
    underscored: true,
    timestamps: true,
    indexes: [
      { unique: true, fields: ['survey_id', 'citizen_id'] },
      { fields: ['survey_id'] },
      { fields: ['citizen_id'] },
      { fields: ['response_date'] }
    ]
  });

  return SurveyResponse;
};
