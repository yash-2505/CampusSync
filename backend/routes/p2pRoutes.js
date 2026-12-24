const express = require('express');
const router = express.Router();
const p2pController = require('../controllers/p2pController');
const { authenticate, requireRole } = require('../middleware/auth');

const CAMPUS_MEMBERS = ['Admin', 'Student', 'Club Organizer', 'Faculty/Staff'];

router.get('/active', authenticate, requireRole(...CAMPUS_MEMBERS), p2pController.getActivePeers);
router.post('/start', authenticate, requireRole(...CAMPUS_MEMBERS), p2pController.startSharing);
router.post('/stop', authenticate, requireRole(...CAMPUS_MEMBERS), p2pController.stopSharing);

module.exports = router;
