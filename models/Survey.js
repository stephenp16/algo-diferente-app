module.exports = (sequelize, DataTypes) => {
  const Survey = sequelize.define('Survey', {
    id: {
      type: DataTypes.CHAR(36),
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4
    },
    title: {
      type: DataTypes.STRING(255),
      allowNull: false
    },
    description: {
      type: DataTypes.TEXT
    },
    creator_id: {
      type: DataTypes.CHAR(36),
      allowNull: false
    },
    start_date: {
      type: DataTypes.DATE,
      allowNull: false
    },
    end_date: {
      type: DataTypes.DATE,
      allowNull: false
    },
    status: {
      type: DataTypes.STRING(50),
      defaultValue: 'DRAFT'
    },
    type: {
      type: DataTypes.STRING(50)
    },
    questions: {
      type: DataTypes.JSON,
      allowNull: false,
      defaultValue: { questions: [] }
    },
    segmentation: {
      type: DataTypes.JSON,
      defaultValue: {}
    },
    partner_id: {
      type: DataTypes.CHAR(36)
    },
    public_visible: {
      type: DataTypes.BOOLEAN,
      defaultValue: false
    },
    requires_login: {
      type: DataTypes.BOOLEAN,
      defaultValue: true
    },
    allows_anonymous: {
      type: DataTypes.BOOLEAN,
      defaultValue: false
    },
    max_responses_per_user: {
      type: DataTypes.INTEGER,
      defaultValue: 1
    }
  }, {
    tableName: 'surveys',
    underscored: true,
    timestamps: true,
    indexes: [
      { fields: ['creator_id'] },
      { fields: ['partner_id'] },
      { fields: ['status'] },
      { fields: ['start_date', 'end_date'] }
    ]
  });

  return Survey;
};
