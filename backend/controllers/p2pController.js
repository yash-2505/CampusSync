const { Op } = require('sequelize');
const UserLiveLocation = require('../models/UserLiveLocation');
const P2PLocation = require('../models/P2PLocation');
const User = require('../models/User');
const Role = require('../models/Role');

const getActivePeers = async (req, res) => {
  try {
    // Expire old P2P sessions automatically
    const now = new Date();
    const expiredSessions = await P2PLocation.findAll({
      where: { Is_active: true, Expires_at: { [Op.lt]: now } }
    });
    for (const sess of expiredSessions) {
      sess.Is_active = false;
      await sess.save();
      await UserLiveLocation.update(
        { is_sharing: false },
        { where: { User_id: sess.Sender_id } }
      );
    }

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
    const lat = Number(Latitude ?? 23.0365);
    const lng = Number(Longitude ?? 72.5539);
    const duration = Math.min(120, Math.max(5, Number(Duration_min || 15)));
    const expiresAt = new Date(Date.now() + duration * 60 * 1000);

    let live = await UserLiveLocation.findOne({ where: { User_id: req.user.User_id } });
    if (live) {
      await live.update({
        Latitude: lat,
        Longitude: lng,
        floor_level: floor_level || 'Ground Floor',
        status_activity: status_activity || 'On Campus',
        is_sharing: true,
        last_ping_time: new Date()
      });
    } else {
      live = await UserLiveLocation.create({
        User_id: req.user.User_id,
        Latitude: lat,
        Longitude: lng,
        floor_level: floor_level || 'Ground Floor',
        status_activity: status_activity || 'On Campus',
        is_sharing: true,
        last_ping_time: new Date()
      });
    }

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
  getActivePeers,
  startSharing,
  stopSharing
};
