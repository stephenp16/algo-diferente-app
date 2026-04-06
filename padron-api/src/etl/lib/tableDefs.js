/**
 * Definicion de las tablas del padron a importar y como mapearlas de MySQL a Postgres.
 *
 * Cada entrada incluye:
 *   - source: nombre de la tabla en el dump MySQL
 *   - target: modelo Sequelize del padron-api
 *   - pk: columna PK
 *   - columns: lista de columnas a leer del MySQL
 *   - mapRow: funcion que transforma una fila MySQL a fila Postgres (opcional)
 *
 * Las tablas estan en orden de dependencia (provincias antes que municipios, etc).
 */

const TABLES = [
  {
    source: 'padron_provinces',
    target: 'PadronProvince',
    pk: 'jce_id',
    columns: ['jce_id', 'name', 'RegID'],
    mapRow: (row) => ({
      jce_id: row.jce_id,
      name: row.name,
      reg_id: row.RegID || null,
    }),
  },
  {
    source: 'padron_municipalities',
    target: 'PadronMunicipality',
    pk: 'jce_id',
    columns: [
      'jce_id',
      'name',
      'province_jce_id',
      'municipality_parent_jce_id',
      'is_municipal_district',
      'RegID',
    ],
    mapRow: (row) => ({
      jce_id: row.jce_id,
      name: row.name,
      province_jce_id: row.province_jce_id,
      parent_municipality_jce_id: row.municipality_parent_jce_id || null,
      is_municipal_district: Boolean(row.is_municipal_district),
      reg_id: row.RegID || null,
    }),
  },
  {
    source: 'padron_colleges',
    target: 'PadronCollege',
    pk: 'jce_id',
    columns: [
      'jce_id',
      'jce_code',
      'jce_description',
      'enclosure_jce_id',
      'enclosure_jce_code',
      'enclosure_jce_description',
      'enclosure_jce_address',
      'circunscription_jce_id',
      'circunscription_jce_code',
      'circunscription_jce_description',
      'province_jce_id',
      'province_jce_description',
      'municipality_jce_id',
      'municipality_jce_description',
      'voters_count',
    ],
    mapRow: (row) => ({ ...row }),
  },
  {
    source: 'padron_citizens',
    target: 'PadronCitizen',
    pk: 'dni',
    columns: [
      'dni',
      'names',
      'surname1',
      'surname2',
      'sex_type',
      'birth_date',
      'province_jce_id',
      'municipality_jce_id',
      'college_jce_id',
      'college_origin_jce_id',
    ],
    mapRow: (row) => ({
      dni: String(row.dni).padStart(11, '0'),
      names: row.names,
      surname1: row.surname1 || null,
      surname2: row.surname2 || null,
      sex_type: row.sex_type || null,
      birth_date: row.birth_date ? new Date(row.birth_date).toISOString().slice(0, 10) : null,
      province_jce_id: row.province_jce_id || null,
      municipality_jce_id: row.municipality_jce_id || null,
      college_jce_id: row.college_jce_id || null,
      college_origin_jce_id: row.college_origin_jce_id || null,
    }),
  },
];

module.exports = { TABLES };
