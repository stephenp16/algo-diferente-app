/**
 * Registro central de modelos del padron-api.
 */
const sequelize = require('../config/database');
const { DataTypes } = require('sequelize');

const PadronProvince = require('./PadronProvince')(sequelize, DataTypes);
const PadronMunicipality = require('./PadronMunicipality')(sequelize, DataTypes);
const PadronCollege = require('./PadronCollege')(sequelize, DataTypes);
const PadronCitizen = require('./PadronCitizen')(sequelize, DataTypes);
const ApiConsumer = require('./ApiConsumer')(sequelize, DataTypes);
const QueryAuditLog = require('./QueryAuditLog')(sequelize, DataTypes);

// --- Asociaciones ---

PadronProvince.hasMany(PadronMunicipality, {
  foreignKey: 'province_jce_id',
  sourceKey: 'jce_id',
  as: 'municipalities',
});
PadronMunicipality.belongsTo(PadronProvince, {
  foreignKey: 'province_jce_id',
  targetKey: 'jce_id',
  as: 'province',
});

PadronMunicipality.hasMany(PadronMunicipality, {
  foreignKey: 'parent_municipality_jce_id',
  sourceKey: 'jce_id',
  as: 'districts',
});
PadronMunicipality.belongsTo(PadronMunicipality, {
  foreignKey: 'parent_municipality_jce_id',
  targetKey: 'jce_id',
  as: 'parentMunicipality',
});

PadronMunicipality.hasMany(PadronCollege, {
  foreignKey: 'municipality_jce_id',
  sourceKey: 'jce_id',
  as: 'colleges',
});
PadronCollege.belongsTo(PadronMunicipality, {
  foreignKey: 'municipality_jce_id',
  targetKey: 'jce_id',
  as: 'municipality',
});

PadronProvince.hasMany(PadronCollege, {
  foreignKey: 'province_jce_id',
  sourceKey: 'jce_id',
  as: 'colleges',
});
PadronCollege.belongsTo(PadronProvince, {
  foreignKey: 'province_jce_id',
  targetKey: 'jce_id',
  as: 'province',
});

PadronCitizen.belongsTo(PadronProvince, {
  foreignKey: 'province_jce_id',
  targetKey: 'jce_id',
  as: 'province',
});
PadronCitizen.belongsTo(PadronMunicipality, {
  foreignKey: 'municipality_jce_id',
  targetKey: 'jce_id',
  as: 'municipality',
});
PadronCitizen.belongsTo(PadronCollege, {
  foreignKey: 'college_jce_id',
  targetKey: 'jce_id',
  as: 'college',
});

QueryAuditLog.belongsTo(ApiConsumer, {
  foreignKey: 'consumer_id',
  as: 'consumer',
});

module.exports = {
  sequelize,
  PadronProvince,
  PadronMunicipality,
  PadronCollege,
  PadronCitizen,
  ApiConsumer,
  QueryAuditLog,
};
