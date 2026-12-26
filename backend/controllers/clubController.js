const Club = require('../models/Club');
const User = require('../models/User');

const getClubs = async (req, res) => {
  try {
    const role = req.user?.Role?.Role_name;
    const includeAll = req.query.includeAll === 'true' && (role === 'Admin' || role === 'Club Organizer' || role === 'Faculty/Staff');
    const where = includeAll ? {} : { Status: 'Approved' };
    const canSeeLeadEmail = role === 'Admin' || role === 'Faculty/Staff';

    const clubs = await Club.findAll({
      where,
      include: [{ model: User, attributes: canSeeLeadEmail ? ['User_id', 'Name', 'Email'] : ['User_id', 'Name'] }],
      order: [['Club_id', 'ASC']]
    });
    res.json(clubs);
  } catch (error) {
    console.error('Error fetching clubs:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

const createClub = async (req, res) => {
  try {
    const { Club_name, Description } = req.body;
    if (!Club_name || !Description) {
      return res.status(400).json({ error: 'Club name and description are required' });
    }

    const role = req.user.Role?.Role_name;
    const club = await Club.create({
      Lead_user_id: req.user.User_id,
      Club_name: Club_name.trim(),
      Description: Description.trim(),
      Status: role === 'Admin' ? 'Approved' : 'Pending'
    });

    res.status(201).json(club);
  } catch (error) {
    console.error('Error creating club:', error);
    res.status(500).json({ error: 'Failed to create club (name may already exist)' });
  }
};

const updateClubStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { Status } = req.body;
    if (!['Pending', 'Approved', 'Rejected'].includes(Status)) {
      return res.status(400).json({ error: 'Invalid club status' });
    }
    const club = await Club.findByPk(id);
    if (!club) return res.status(404).json({ error: 'Club not found' });

    club.Status = Status;
    await club.save();
    res.json(club);
  } catch (error) {
    console.error('Error updating club status:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

module.exports = {
  getClubs,
  createClub,
  updateClubStatus
};
