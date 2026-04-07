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
    },
    // Phase 2: enlaces publicos compartibles
    slug: {
      type: DataTypes.STRING(255),
      unique: true,
      allowNull: true
    },
    share_token: {
      type: DataTypes.STRING(64),
      unique: true,
      allowNull: true
    },
    public_enabled: {
      type: DataTypes.BOOLEAN,
      defaultValue: false
    },
    public_response_count: {
      type: DataTypes.INTEGER,
      defaultValue: 0
    }
  }, {
    tableName: 'surveys',
    underscored: true,
    timestamps: true,
    indexes: [
      { fields: ['creator_id'] },
      { fields: ['partner_id'] },
      { fields: ['status'] },
      { fields: ['start_date', 'end_date'] },
      { fields: ['slug'] },
      { fields: ['share_token'] },
      { fields: ['public_enabled'] }
    ]
  });

  return Survey;
};
