const express = require('express');
const router = express.Router();
const announcementController = require('../controllers/announcementController');
const { authenticate, requireRole } = require('../middleware/auth');

router.get('/', announcementController.getAnnouncements);
router.post('/', authenticate, requireRole('Admin', 'Club Organizer', 'Faculty/Staff'), announcementController.createAnnouncement);
router.delete('/:id', authenticate, requireRole('Admin', 'Club Organizer', 'Faculty/Staff'), announcementController.deleteAnnouncement);

module.exports = router;
