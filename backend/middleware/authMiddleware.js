// middleware/authMiddleware.js
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { hasPermission, hasDashboardAccess, ROLES } = require('../utils/permissions');

const authMiddleware = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        message: 'Access denied. Please login first.',
        redirectTo: '/login.html'
      });
    }

    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    const user = await User.findById(decoded.userId);
    if (!user) {
      return res.status(401).json({ message: 'User not found. Please login again.' });
    }
    if (user.isActive === false) {
      return res.status(403).json({ message: 'Your account has been disabled. Contact the Super Admin.' });
    }

    req.user = user;
    req.userId = user._id;
    next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({ message: 'Session expired. Please login again.' });
    }
    return res.status(401).json({ message: 'Invalid token. Please login again.' });
  }
};

module.exports = authMiddleware;

module.exports.requireDashboardAccess = (req, res, next) => {
  if (!hasDashboardAccess(req.user)) {
    return res.status(403).json({ message: 'Admin dashboard access is required.' });
  }
  next();
};

module.exports.requirePermission = (permission) => (req, res, next) => {
  if (!hasPermission(req.user, permission)) {
    return res.status(403).json({
      message: `Permission denied. Required permission: ${permission}`
    });
  }
  next();
};

module.exports.requireSuperAdmin = (req, res, next) => {
  if (!req.user || req.user.role !== ROLES.SUPER_ADMIN) {
    return res.status(403).json({ message: 'Super Admin privileges are required.' });
  }
  next();
};

// Backwards-compatible aliases
module.exports.requireStaff = (req, res, next) => {
  if (!hasDashboardAccess(req.user)) {
    return res.status(403).json({ message: 'Editing access is required.' });
  }
  next();
};

module.exports.requireAdmin = (req, res, next) => {
  if (!req.user || req.user.role !== 'super_admin') {
    return res.status(403).json({ message: 'Super Administrator access is required.' });
  }
  next();
};
