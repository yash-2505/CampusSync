const express = require('express');
const router = express.Router();
const clubController = require('../controllers/clubController');
const { authenticate, optionalAuth, requireRole } = require('../middleware/auth');

router.get('/', optionalAuth, clubController.getClubs);
router.post('/', authenticate, requireRole('Admin', 'Club Organizer', 'Faculty/Staff'), clubController.createClub);
router.patch('/:id/status', authenticate, requireRole('Admin'), clubController.updateClubStatus);

module.exports = router;
