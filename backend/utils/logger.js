// backend/utils/logger.js
const ActivityLog = require('../models/ActivityLog');

async function logActivity({ req, user, action, entityType = 'system', entityId = '', details = '' }) {
  try {
    const actor = user || (req && req.user) || null;
    await ActivityLog.create({
      user: actor ? actor._id : null,
      userName: actor ? actor.name : 'System',
      userEmail: actor ? actor.email : '',
      userRole: actor ? actor.role : '',
      action,
      entityType,
      entityId: entityId ? String(entityId) : '',
      details,
      ipAddress: req ? (req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '') : ''
    });
  } catch (err) {
    console.error('ActivityLog error:', err.message);
  }
}

module.exports = { logActivity };
