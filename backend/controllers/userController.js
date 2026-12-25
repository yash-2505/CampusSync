const sequelize = require('../config/database');
const User = require('../models/User');
const Role = require('../models/Role');
const Admin = require('../models/Admin');
const { formatUserPayload } = require('./authController');
const { revokeAllUserSessions } = require('../utils/tokens');
const { sendAccountStatusEmail } = require('../utils/mailer');

const getMyProfile = async (req, res) => {
  return res.json({ user: formatUserPayload(req.user) });
};

const updateMyProfile = async (req, res) => {
  try {
    const { Name, Phone } = req.validatedBody;
    const user = await User.findByPk(req.user.User_id, {
      include: [
        { model: Role, attributes: ['Role_name'] },
        { model: Admin, required: false }
      ]
    });
    if (!user) return res.status(404).json({ error: 'User not found' });

    user.Name = Name;
    user.Phone = Phone;
    await user.save();

    return res.json({
      message: 'Profile updated successfully',
      user: formatUserPayload(user)
    });
  } catch (error) {
    console.error('Update Profile Error:', error);
    return res.status(500).json({ error: 'Failed to update profile' });
  }
};

const getUsers = async (req, res) => {
  try {
    const isFaculty = req.user.Role?.Role_name === 'Faculty/Staff';

    // Faculty/Staff only see the Pending verified Student verification queue, without Phone PII
    const attributes = isFaculty
      ? ['User_id', 'Name', 'Email', 'College_id', 'Status', 'email_verified', 'Created_at']
      : { exclude: ['Password'] };

    const where = isFaculty ? { Status: 'Pending', email_verified: true } : {};
    const roleInclude = isFaculty
      ? { model: Role, attributes: ['Role_id', 'Role_name'], where: { Role_name: 'Student' }, required: true }
      : { model: Role, attributes: ['Role_id', 'Role_name'] };

    const include = isFaculty ? [roleInclude] : [roleInclude, { model: Admin, required: false }];

    const users = await User.findAll({
      where,
      attributes,
      include,
      order: [['User_id', 'ASC']]
    });

    const priority = { Pending: 0, Rejected: 1, Active: 2, Suspended: 3 };
    users.sort((a, b) => (priority[a.Status] ?? 9) - (priority[b.Status] ?? 9) || a.User_id - b.User_id);

    return res.json(users);
  } catch (error) {
    console.error('Error fetching users:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

const updateUserStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { Status, rejection_reason } = req.validatedBody;

    if (Number(id) === req.user.User_id && Status !== 'Active') {
      return res.status(400).json({ error: 'You cannot suspend your own active account' });
    }

    const user = await User.findByPk(id, {
      include: [{ model: Role, attributes: ['Role_name'] }]
    });
    if (!user) return res.status(404).json({ error: 'User not found' });

    const callerRole = req.user.Role?.Role_name;
    const targetRole = user.Role?.Role_name;

    if (callerRole === 'Faculty/Staff') {
      if (targetRole !== 'Student') {
        return res.status(403).json({
          error: 'Faculty/Staff can only approve or reject pending Student registrations.'
        });
      }
      if (user.Status !== 'Pending' || !['Active', 'Rejected'].includes(Status)) {
        return res.status(403).json({
          error: 'Faculty/Staff can only move Pending students to Active or Rejected. Contact Admin to suspend active accounts.'
        });
      }
    }

    if (targetRole === 'Admin' && Status !== 'Active') {
      return res.status(403).json({ error: 'Cannot suspend or demote an Admin account' });
    }

    if (Status === 'Active' && !user.email_verified) {
      return res.status(400).json({ error: 'User must verify their email address before activation.' });
    }

    await sequelize.transaction(async (t) => {
      user.Status = Status;
      if (Status === 'Rejected' && rejection_reason) {
        user.rejection_reason = rejection_reason;
      } else if (Status === 'Active') {
        user.rejection_reason = null;
      }
      if (Status === 'Suspended' || Status === 'Rejected') {
        user.token_version = (user.token_version || 0) + 1;
        await revokeAllUserSessions(user.User_id, t);
      }
      await user.save({ transaction: t });
    });

    if (['Active', 'Rejected', 'Suspended'].includes(Status)) {
      sendAccountStatusEmail({
        to: user.Email,
        name: user.Name,
        role: targetRole,
        status: Status,
        reason: rejection_reason || user.rejection_reason
      }).catch((err) => console.error('Status email failed:', err.message));
    }

    return res.json({
      message: `${user.Name} (${targetRole}) marked as ${Status}`,
      userId: user.User_id,
      Status: user.Status
    });
  } catch (error) {
    console.error('Error updating user status:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

const updateAdminPermissions = async (req, res) => {
  try {
    const { id } = req.params;
    const { Department, Designation, can_approve_events, can_modify_facilities } = req.validatedBody;
    const user = await User.findByPk(id, { include: [{ model: Role, attributes: ['Role_name'] }, { model: Admin, required: false }] });
    if (!user || user.Role?.Role_name !== 'Admin') {
      return res.status(404).json({ error: 'Admin user not found' });
    }

    const [profile] = await Admin.findOrCreate({
      where: { User_id: user.User_id },
      defaults: {
        Department: Department || 'Campus Operations',
        Designation: Designation || 'Administrator',
        can_approve_events: can_approve_events ?? true,
        can_modify_facilities: can_modify_facilities ?? true
      }
    });

    await profile.update({
      Department: Department ?? profile.Department,
      Designation: Designation ?? profile.Designation,
      can_approve_events: can_approve_events ?? profile.can_approve_events,
      can_modify_facilities: can_modify_facilities ?? profile.can_modify_facilities
    });

    return res.json({ message: 'Admin permissions updated', adminProfile: profile });
  } catch (error) {
    console.error('Update Admin Permissions Error:', error);
    return res.status(500).json({ error: 'Failed to update admin permissions' });
  }
};

const deleteUser = async (req, res) => {
  try {
    const { id } = req.params;
    if (Number(id) === req.user.User_id) {
      return res.status(400).json({ error: 'You cannot delete your own account' });
    }
    const user = await User.findByPk(id, { include: [{ model: Role, attributes: ['Role_name'] }] });
    if (!user) return res.status(404).json({ error: 'User not found' });
    if (user.Role?.Role_name === 'Admin') {
      return res.status(403).json({ error: 'Admin accounts cannot be deleted through this endpoint' });
    }

    await user.destroy();
    return res.json({ message: 'User deleted successfully' });
  } catch (error) {
    console.error('Error deleting user:', error);
    return res.status(500).json({ error: 'Cannot delete user with existing linked records; suspend instead.' });
  }
};

module.exports = {
  getMyProfile,
  updateMyProfile,
  getUsers,
  updateUserStatus,
  updateAdminPermissions,
  deleteUser
};
