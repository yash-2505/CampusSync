const express = require('express');
const router = express.Router();
const eventController = require('../controllers/eventController');
const { authenticate, optionalAuth, requireRole } = require('../middleware/auth');

router.get('/', optionalAuth, eventController.getEvents);
router.post('/', authenticate, requireRole('Admin', 'Club Organizer', 'Faculty/Staff'), eventController.createEvent);

router.get('/my-tickets', authenticate, eventController.getMyTickets);
router.get('/audit-logs', authenticate, requireRole('Admin', 'Club Organizer'), eventController.getAuditLogs);
router.get('/verify/:ticketCode', eventController.verifyPassPublic);

router.post('/rsvp', authenticate, requireRole('Student'), eventController.rsvpEvent);
router.delete('/tickets/:ticketId', authenticate, eventController.cancelTicket);
router.post('/scan', authenticate, requireRole('Admin', 'Club Organizer'), eventController.scanTicket);

router.put('/:id', authenticate, requireRole('Admin', 'Club Organizer'), eventController.updateEvent);
router.patch('/:id/approval', authenticate, requireRole('Admin', 'Faculty/Staff'), eventController.approveEvent);
router.get('/:id/attendees', authenticate, requireRole('Admin', 'Club Organizer', 'Faculty/Staff'), eventController.getEventAttendees);

module.exports = router;
