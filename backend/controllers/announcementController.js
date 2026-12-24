const Announcement = require('../models/Announcement');
const User = require('../models/User');
const Role = require('../models/Role');
const Club = require('../models/Club');

const getAnnouncements = async (req, res) => {
  try {
    const announcements = await Announcement.findAll({
      where: { Status: 'Active' },
      include: [
        { model: User, attributes: ['User_id', 'Name'], include: [{ model: Role, attributes: ['Role_name'] }] },
        { model: Club, attributes: ['Club_id', 'Club_name'], required: false }
      ],
      order: [['Created_at', 'DESC']]
    });
    res.json(announcements);
  } catch (error) {
    console.error('Error fetching announcements:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

const createAnnouncement = async (req, res) => {
  try {
    const { Title, Message, Scope, Department, Club_id } = req.body;
    if (!Title || !Message) {
      return res.status(400).json({ error: 'Title and message are required' });
    }

    const validScopes = ['Campus', 'Department', 'Club'];
    const resolvedScope = validScopes.includes(Scope) ? Scope : 'Campus';

    const announcement = await Announcement.create({
      User_id: req.user.User_id,
      Club_id: resolvedScope === 'Club' && Club_id ? Number(Club_id) : null,
      Title: Title.trim(),
      Message: Message.trim(),
      Scope: resolvedScope,
      Department: resolvedScope === 'Department' ? (Department || 'General') : null,
      Status: 'Active'
    });

    const full = await Announcement.findByPk(announcement.Announcement_id, {
      include: [
        { model: User, attributes: ['User_id', 'Name'], include: [{ model: Role, attributes: ['Role_name'] }] },
        { model: Club, attributes: ['Club_id', 'Club_name'], required: false }
      ]
    });
    res.status(201).json(full);
  } catch (error) {
    console.error('Error creating announcement:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

const deleteAnnouncement = async (req, res) => {
  try {
    const { id } = req.params;
    const item = await Announcement.findByPk(id);
    if (!item) return res.status(404).json({ error: 'Announcement not found' });

    if (req.user.Role?.Role_name !== 'Admin' && item.User_id !== req.user.User_id) {
      return res.status(403).json({ error: 'Unauthorized to remove this announcement' });
    }

    await item.destroy();
    res.json({ message: 'Announcement removed' });
  } catch (error) {
    console.error('Error deleting announcement:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

module.exports = {
  getAnnouncements,
  createAnnouncement,
  deleteAnnouncement
};
