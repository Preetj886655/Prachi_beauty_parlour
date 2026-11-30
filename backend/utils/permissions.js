// backend/utils/permissions.js
// Central Role-Based Access Control (RBAC) definitions

const ROLES = {
  SUPER_ADMIN: 'super_admin',
  ADMIN: 'admin',
  CONTENT_MANAGER: 'content_manager',
  VIEWER: 'viewer',
  USER: 'user'
};

const ALL_PERMISSIONS = [
  'view_dashboard',
  'manage_users',
  'manage_media',
  'manage_products',
  'manage_services',
  'manage_content',
  'manage_categories',
  'manage_settings',
  'view_logs'
];

const ROLE_DEFAULT_PERMISSIONS = {
  super_admin: [...ALL_PERMISSIONS],
  admin: [
    'view_dashboard',
    'manage_media',
    'manage_products',
    'manage_services',
    'manage_content',
    'manage_categories',
    'view_logs'
  ],
  content_manager: [
    'view_dashboard',
    'manage_media',
    'manage_content',
    'manage_categories'
  ],
  // Legacy 'editor' role mapped to content_manager capabilities
  editor: [
    'view_dashboard',
    'manage_media',
    'manage_products',
    'manage_services',
    'manage_content',
    'manage_categories'
  ],
  viewer: [
    'view_dashboard',
    'view_logs'
  ],
  user: []
};

const DASHBOARD_ROLES = ['super_admin'];

function normalizeRole(role) {
  if (!role) return 'user';
  return role === 'editor' ? 'content_manager' : role;
}

function getEffectivePermissions(user) {
  if (!user) return [];
  if (user.role === 'super_admin') return [...ALL_PERMISSIONS];
  if (Array.isArray(user.permissions) && user.permissions.length > 0) {
    return user.permissions.filter(p => ALL_PERMISSIONS.includes(p));
  }
  return ROLE_DEFAULT_PERMISSIONS[user.role] || [];
}

function hasPermission(user, permission) {
  if (!user || user.isActive === false || user.role !== ROLES.SUPER_ADMIN) return false;
  return getEffectivePermissions(user).includes(permission);
}

function hasDashboardAccess(user) {
  if (!user || user.isActive === false) return false;
  return user.role === ROLES.SUPER_ADMIN;
}

module.exports = {
  ROLES,
  ALL_PERMISSIONS,
  ROLE_DEFAULT_PERMISSIONS,
  DASHBOARD_ROLES,
  normalizeRole,
  getEffectivePermissions,
  hasPermission,
  hasDashboardAccess
};
