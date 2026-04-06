module.exports = (sequelize, DataTypes) => {
  const AdminUser = sequelize.define('AdminUser', {
    id: {
      type: DataTypes.CHAR(36),
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4
    },
    full_name: {
      type: DataTypes.STRING(255),
      allowNull: false
    },
    email: {
      type: DataTypes.STRING(255),
      allowNull: false,
      unique: true
    },
    password_hash: {
      type: DataTypes.STRING(255),
      allowNull: false
    },
    role: {
      type: DataTypes.STRING(50),
      allowNull: false,
      validate: {
        isIn: [['SUPERADMIN', 'ADMIN', 'PARTNER', 'INSTITUTION']]
      }
    },
    partner_id: {
      type: DataTypes.CHAR(36)
    },
    institution_id: {
      type: DataTypes.CHAR(36)
    },
    active: {
      type: DataTypes.BOOLEAN,
      defaultValue: true
    },
    last_login_date: {
      type: DataTypes.DATE
    },
    failed_login_attempts: {
      type: DataTypes.INTEGER,
      defaultValue: 0
    },
    locked_until: {
      type: DataTypes.DATE
    },
    has_2fa: {
      type: DataTypes.BOOLEAN,
      defaultValue: false
    },
    secret_2fa: {
      type: DataTypes.STRING(255)
    }
  }, {
    tableName: 'admin_users',
    underscored: true,
    timestamps: true,
    indexes: [
      { fields: ['email'] },
      { fields: ['role'] },
      { fields: ['partner_id'] },
      { fields: ['institution_id'] },
      { fields: ['active'] }
    ]
  });

  return AdminUser;
};
