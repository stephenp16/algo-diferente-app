module.exports = (sequelize, DataTypes) => {
  const MlPrediction = sequelize.define('MlPrediction', {
    id: {
      type: DataTypes.CHAR(36),
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4
    },
    model_type: {
      type: DataTypes.STRING(100),
      allowNull: false
    },
    model_version: {
      type: DataTypes.STRING(20)
    },
    input_data: {
      type: DataTypes.JSON,
      allowNull: false
    },
    prediction: {
      type: DataTypes.JSON,
      allowNull: false
    },
    confidence_score: {
      type: DataTypes.DECIMAL(5, 4),
      allowNull: false
    },
    posterior_validation: {
      type: DataTypes.BOOLEAN
    },
    validation_date: {
      type: DataTypes.DATE
    },
    prediction_date: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW
    }
  }, {
    tableName: 'ml_predictions',
    underscored: true,
    timestamps: true,
    updatedAt: false,
    indexes: [
      { fields: ['model_type'] },
      { fields: ['prediction_date'] },
      { fields: ['confidence_score'] }
    ]
  });

  return MlPrediction;
};
