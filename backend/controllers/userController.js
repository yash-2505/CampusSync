const User = require('../models/User');
const Role = require('../models/Role');
const Admin = require('../models/Admin');

const getUsers = async (req, res) => {
  try {
    const isFaculty = req.user.Role?.Role_name === 'Faculty/Staff';
    const roleInclude = isFaculty
      ? { model: Role, attributes: ['Role_id', 'Role_name'], where: { Role_name: 'Student' }, required: true }
      : { model: Role, attributes: ['Role_id', 'Role_name'] };

    const users = await User.findAll({
      attributes: { exclude: ['Password'] },
      include: [
        roleInclude,
        { model: Admin, required: false }
      ],
      order: [['User_id', 'ASC']]
    });

    const priority = { Pending: 0, Rejected: 1, Active: 2, Suspended: 3 };
    users.sort((a, b) => (priority[a.Status] ?? 9) - (priority[b.Status] ?? 9) || a.User_id - b.User_id);

    res.json(users);
  } catch (error) {
    console.error('Error fetching users:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

const updateUserStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { Status } = req.body;
    const validStatuses = ['Active', 'Suspended', 'Pending', 'Rejected'];
    if (!validStatuses.includes(Status)) {
      return res.status(400).json({ error: 'Invalid status. Use Active, Suspended, Pending, or Rejected.' });
    }

    if (Number(id) === req.user.User_id && Status !== 'Active') {
      return res.status(400).json({ error: 'You cannot suspend your own active account' });
    }

    const user = await User.findByPk(id, {
      include: [{ model: Role, attributes: ['Role_name'] }]
    });
    if (!user) return res.status(404).json({ error: 'User not found' });

    const callerRole = req.user.Role?.Role_name;
    const targetRole = user.Role?.Role_name;

    if (callerRole === 'Faculty/Staff' && targetRole !== 'Student') {
      return res.status(403).json({
        error: 'Faculty/Staff can only approve or manage Student registrations. Contact Admin for Organizer or Faculty accounts.'
      });
    }

    if (targetRole === 'Admin' && Status !== 'Active') {
      return res.status(403).json({ error: 'Cannot suspend or demote an Admin account' });
    }

    user.Status = Status;
    await user.save();
    res.json({ message: `${user.Name} (${targetRole}) marked as ${Status}`, userId: user.User_id, Status: user.Status });
  } catch (error) {
    console.error('Error updating user status:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

const deleteUser = async (req, res) => {
  try {
    const { id } = req.params;
    if (Number(id) === req.user.User_id) {
      return res.status(400).json({ error: 'You cannot delete your own account' });
    }
    const user = await User.findByPk(id);
    if (!user) return res.status(404).json({ error: 'User not found' });

    await user.destroy();
    res.json({ message: 'User deleted successfully' });
  } catch (error) {
    console.error('Error deleting user:', error);
    res.status(500).json({ error: 'Cannot delete user with existing linked records; suspend instead.' });
  }
};

module.exports = {
  getUsers,
  updateUserStatus,
  deleteUser
};
