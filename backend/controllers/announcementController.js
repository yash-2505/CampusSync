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
    if (!Title || !String(Title).trim() || !Message || !String(Message).trim()) {
      return res.status(400).json({ error: 'Title and message are required' });
    }

    const role = req.user.Role?.Role_name;
    const validScopes = ['Campus', 'Department', 'Club'];
    let resolvedScope = validScopes.includes(Scope) ? Scope : 'Campus';

    if (role === 'Club Organizer') {
      resolvedScope = 'Club';
      if (!Club_id) {
        return res.status(400).json({ error: 'Select the approved club you lead to post a club announcement' });
      }
    } else if (role === 'Faculty/Staff' && resolvedScope === 'Campus') {
      resolvedScope = 'Department';
    }

    let resolvedClubId = null;
    if (resolvedScope === 'Club') {
      if (!Club_id) {
        return res.status(400).json({ error: 'Club_id is required for Club announcements' });
      }
      const club = await Club.findByPk(Number(Club_id));
      if (!club || club.Status !== 'Approved') {
        return res.status(404).json({ error: 'Approved club not found' });
      }
      if (role === 'Club Organizer' && club.Lead_user_id !== req.user.User_id) {
        return res.status(403).json({ error: 'You can only post announcements for clubs you lead.' });
      }
      resolvedClubId = club.Club_id;
    }

    const announcement = await Announcement.create({
      User_id: req.user.User_id,
      Club_id: resolvedClubId,
      Title: String(Title).trim().slice(0, 150),
      Message: String(Message).trim().slice(0, 2000),
      Scope: resolvedScope,
      Department: resolvedScope === 'Department' ? String(Department || 'General').trim().slice(0, 100) : null,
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
