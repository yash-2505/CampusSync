const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Role = require('../models/Role');
const Admin = require('../models/Admin');

const JWT_SECRET = process.env.JWT_SECRET || 'dev_campus_sync_secret_key';

/**
 * Load authenticated user with role and admin profile from a JWT token.
 */
async function resolveUserFromToken(token) {
  const decoded = jwt.verify(token, JWT_SECRET);
  const userId = decoded?.user?.id;
  if (!userId) return null;

  return User.findByPk(userId, {
    attributes: { exclude: ['Password'] },
    include: [
      { model: Role, attributes: ['Role_id', 'Role_name', 'Description'] },
      { model: Admin, required: false }
    ]
  });
}

const authenticate = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    const token = authHeader.slice(7).trim();
    const user = await resolveUserFromToken(token);
    if (!user) {
      return res.status(401).json({ error: 'Invalid or expired session' });
    }
    if (user.Status === 'Suspended') {
      return res.status(403).json({ error: 'Account suspended' });
    }
    if (user.Status === 'Rejected') {
      return res.status(403).json({
        error: `Your request as ${user.Role?.Role_name || 'user'} has been denied. Please register again or try selecting another role.`
      });
    }
    if (user.Status === 'Pending') {
      return res.status(403).json({ error: 'Account pending administrator approval' });
    }

    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
};

const optionalAuth = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization || '';
    if (authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice(7).trim();
      const user = await resolveUserFromToken(token);
      if (user && user.Status === 'Active') {
        req.user = user;
      }
    }
  } catch {
    // Ignore invalid optional tokens for public endpoints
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

module.exports = {
  JWT_SECRET,
  authenticate,
  optionalAuth,
  requireRole
};
