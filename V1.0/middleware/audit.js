const { AuditLog } = require('../models');

const auditLog = (action) => {
  return async (req, res, next) => {
    const originalJson = res.json.bind(res);

    res.json = async (data) => {
      try {
        await AuditLog.create({
          action,
          entity_type: req.baseUrl.replace('/api/', ''),
          entity_id: req.params.id || (data && data.id) || null,
          user_id: req.user ? req.user.id : null,
          data_before: req._auditBefore || null,
          data_after: data || null,
          ip_origin: req.ip || req.connection.remoteAddress,
          user_agent: req.headers['user-agent']
        });
      } catch (_) {
        // Don't fail the request if audit logging fails
      }
      return originalJson(data);
    };

    next();
  };
};

const captureBeforeState = (model) => {
  return async (req, res, next) => {
    if (req.params.id) {
      try {
        const record = await model.findByPk(req.params.id);
        if (record) {
          req._auditBefore = record.toJSON();
        }
      } catch (_) {
        // Continue even if we can't capture before state
      }
    }
    next();
  };
};

module.exports = { auditLog, captureBeforeState };
