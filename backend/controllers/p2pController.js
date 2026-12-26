const { Op } = require('sequelize');
const UserLiveLocation = require('../models/UserLiveLocation');
const P2PLocation = require('../models/P2PLocation');
const User = require('../models/User');
const Role = require('../models/Role');
const { isWithinAuCampus } = require('../utils/campusBounds');

async function expireStaleP2pSessions(io = null) {
  try {
    const now = new Date();
    const expiredSessions = await P2PLocation.findAll({
      where: { Is_active: true, Expires_at: { [Op.lt]: now } }
    });
    if (expiredSessions.length === 0) return 0;

    const expiredUserIds = [...new Set(expiredSessions.map((s) => s.Sender_id))];
    await P2PLocation.update(
      { Is_active: false },
      { where: { Is_active: true, Expires_at: { [Op.lt]: now } } }
    );
    await UserLiveLocation.update(
      { is_sharing: false },
      { where: { User_id: { [Op.in]: expiredUserIds } } }
    );

    if (io) {
      for (const uid of expiredUserIds) {
        io.emit('peerLocationStopped', { User_id: uid });
      }
    }
    return expiredUserIds.length;
  } catch (err) {
    console.error('Error expiring stale P2P sessions:', err.message);
    return 0;
  }
}

const getActivePeers = async (req, res) => {
  try {
    await expireStaleP2pSessions(req.app.get('io'));

    const activeLocations = await UserLiveLocation.findAll({
      where: { is_sharing: true },
      include: [
        {
          model: User,
          attributes: ['User_id', 'Name', 'College_id'],
          include: [{ model: Role, attributes: ['Role_name'] }]
        }
      ],
      order: [['last_ping_time', 'DESC']]
    });

    res.json(activeLocations);
  } catch (error) {
    console.error('Error fetching active peers:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

const startSharing = async (req, res) => {
  try {
    const { Latitude, Longitude, floor_level, status_activity, Duration_min } = req.body;
    const lat = Number(Latitude);
    const lng = Number(Longitude);
    if (!isWithinAuCampus(lat, lng)) {
      return res.status(400).json({
        error: 'Peer Radar coordinates must be inside the Ahmedabad University campus perimeter.'
      });
    }
    const duration = Math.min(120, Math.max(5, Number(Duration_min || 15)));
    const expiresAt = new Date(Date.now() + duration * 60 * 1000);
    const cleanFloor = String(floor_level || 'Ground Floor').trim().slice(0, 20);
    const cleanActivity = String(status_activity || 'On Campus').trim().slice(0, 100);

    let live = await UserLiveLocation.findOne({ where: { User_id: req.user.User_id } });
    if (live) {
      await live.update({
        Latitude: lat,
        Longitude: lng,
        floor_level: cleanFloor,
        status_activity: cleanActivity,
        is_sharing: true,
        last_ping_time: new Date()
      });
    } else {
      live = await UserLiveLocation.create({
        User_id: req.user.User_id,
        Latitude: lat,
        Longitude: lng,
        floor_level: cleanFloor,
        status_activity: cleanActivity,
        is_sharing: true,
        last_ping_time: new Date()
      });
    }

    await P2PLocation.update(
      { Is_active: false },
      { where: { Sender_id: req.user.User_id, Is_active: true } }
    );

    await P2PLocation.create({
      Sender_id: req.user.User_id,
      Receiver_id: req.user.User_id,
      Latitude: lat,
      Longitude: lng,
      Duration_min: duration,
      Expires_at: expiresAt,
      Is_active: true
    });

    const payload = {
      location_ping_id: live.location_ping_id,
      User_id: req.user.User_id,
      Latitude: Number(live.Latitude),
      Longitude: Number(live.Longitude),
      floor_level: live.floor_level,
      status_activity: live.status_activity,
      is_sharing: true,
      last_ping_time: live.last_ping_time,
      expiresAt,
      User: {
        User_id: req.user.User_id,
        Name: req.user.Name,
        College_id: req.user.College_id,
        Role: { Role_name: req.user.Role?.Role_name }
      }
    };

    const io = req.app.get('io');
    if (io) io.emit('peerLocationUpdate', payload);

    res.status(201).json({ message: 'Live location beacon started', expiresAt, peer: payload });
  } catch (error) {
    console.error('Error starting P2P share:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

const stopSharing = async (req, res) => {
  try {
    await UserLiveLocation.update(
      { is_sharing: false },
      { where: { User_id: req.user.User_id } }
    );
    await P2PLocation.update(
      { Is_active: false },
      { where: { Sender_id: req.user.User_id, Is_active: true } }
    );

    const io = req.app.get('io');
    if (io) io.emit('peerLocationStopped', { User_id: req.user.User_id });

    res.json({ message: 'Live location sharing stopped' });
  } catch (error) {
    console.error('Error stopping P2P share:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

module.exports = {
  expireStaleP2pSessions,
  getActivePeers,
  startSharing,
  stopSharing
};
