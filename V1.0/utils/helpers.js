const crypto = require('crypto');

const generateApiKey = () => {
  return 'rc_' + crypto.randomBytes(32).toString('hex');
};

const generateShareCode = () => {
  return crypto.randomBytes(4).toString('hex').toUpperCase();
};

const generateQRCode = (data) => {
  // Returns a simple identifier to be used with a QR library on the frontend
  return `QR_${crypto.randomBytes(8).toString('hex')}`;
};

const paginate = (query, { page = 1, limit = 20 }) => {
  const offset = (page - 1) * limit;
  return {
    ...query,
    limit: Math.min(parseInt(limit), 100),
    offset: parseInt(offset)
  };
};

const buildPaginationMeta = (total, page, limit) => {
  return {
    total,
    page: parseInt(page),
    limit: parseInt(limit),
    totalPages: Math.ceil(total / limit),
    hasNext: page * limit < total,
    hasPrev: page > 1
  };
};

const sanitizeOutput = (obj, excludeFields = []) => {
  if (!obj) return obj;
  const data = obj.toJSON ? obj.toJSON() : { ...obj };
  excludeFields.forEach(field => delete data[field]);
  return data;
};

const slugify = (text) => {
  return text
    .toString()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^\w-]+/g, '')
    .replace(/--+/g, '-');
};

const getDeviceHash = (userAgent) => {
  return crypto.createHash('sha256').update(userAgent || 'unknown').digest('hex');
};

module.exports = {
  generateApiKey,
  generateShareCode,
  generateQRCode,
  paginate,
  buildPaginationMeta,
  sanitizeOutput,
  slugify,
  getDeviceHash
};
