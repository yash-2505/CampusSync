const User = require('../models/User');
const Role = require('../models/Role');
const Admin = require('../models/Admin');
const { verifyAccessToken } = require('../utils/tokens');

/**
 * Load authenticated active user with role and admin profile from a verified access JWT.
 * Rejects tokens whose token_version (tv) no longer matches the database.
 */
async function resolveUserFromToken(token) {
  const decoded = verifyAccessToken(token);
  const userId = decoded?.sub;
  if (!userId) return null;

  const user = await User.findByPk(userId, {
    attributes: { exclude: ['Password'] },
    include: [
      { model: Role, attributes: ['Role_id', 'Role_name', 'Description'] },
      { model: Admin, required: false }
    ]
  });

  if (!user) return null;
  if (Number(decoded.tv ?? -1) !== Number(user.token_version ?? 0)) {
    return null;
  }

  return user;
}

const authenticate = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    const user = await resolveUserFromToken(token);
    if (!user) {
      return res.status(401).json({ error: 'Invalid or expired session' });
    }
    if (!user.email_verified) {
      return res.status(403).json({
        error: 'Please verify your email address before continuing.',
        code: 'EMAIL_NOT_VERIFIED'
      });
    }
    if (user.Status === 'Suspended') {
      return res.status(403).json({ error: 'Account suspended. Contact Campus Admin.' });
    }
    if (user.Status === 'Rejected') {
      return res.status(403).json({
        error: `Your request as ${user.Role?.Role_name || 'user'} was denied. Contact Campus Admin for assistance.`
      });
    }
    if (user.Status === 'Pending') {
      return res.status(403).json({ error: 'Account pending administrator approval' });
    }

    req.user = user;
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
};

const optionalAuth = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization || '';
    if (authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice(7).trim();
      const user = await resolveUserFromToken(token);
      if (user && user.Status === 'Active' && user.email_verified) {
        req.user = user;
      }
    }
  } catch {
    // Ignore invalid optional tokens on public endpoints
  }
  next();
};

const requireRole = (...allowedRoles) => (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  const roleName = req.user.Role?.Role_name;
  if (!allowedRoles.includes(roleName)) {
    return res.status(403).json({ error: `Access restricted to: ${allowedRoles.join(', ')}` });
  }
  next();
};

/**
 * Fail-closed check for fine-grained Admin privileges.
 * Missing Admin profile row always denies access.
 */
function hasAdminPermission(user, flag) {
  return Boolean(user && user.Role?.Role_name === 'Admin' && user.Admin && user.Admin[flag] === true);
}

const requireAdminPermission = (flag) => (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  if (!hasAdminPermission(req.user, flag)) {
    return res.status(403).json({ error: `Admin privilege required: ${flag}` });
  }
  next();
};

module.exports = {
  resolveUserFromToken,
  authenticate,
  optionalAuth,
  requireRole,
  hasAdminPermission,
  requireAdminPermission
};
