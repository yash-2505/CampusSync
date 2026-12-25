const express = require('express');
const router = express.Router();
const eventController = require('../controllers/eventController');
const { authenticate, optionalAuth, requireRole } = require('../middleware/auth');
const { bookEventSchema, validate } = require('../utils/validation');

router.get('/', optionalAuth, eventController.getEvents);
router.post('/', authenticate, requireRole('Admin', 'Club Organizer', 'Faculty/Staff'), eventController.createEvent);

router.get('/my-tickets', authenticate, eventController.getMyTickets);
router.get('/audit-logs', authenticate, requireRole('Admin', 'Club Organizer'), eventController.getAuditLogs);

// Privacy-safe verification (signed ?token=... preferred; legacy :ticketCode fallback)
router.get('/verify', optionalAuth, eventController.verifyPassPublic);
router.get('/verify/:ticketCode', optionalAuth, eventController.verifyPassPublic);

// Multi-role atomic booking (allowed_roles enforced inside controller)
router.post('/book', authenticate, validate(bookEventSchema), eventController.bookEvent);
router.post('/rsvp', authenticate, validate(bookEventSchema), eventController.rsvpEvent);

router.delete('/tickets/:ticketId', authenticate, eventController.cancelTicket);
router.post('/scan', authenticate, requireRole('Admin', 'Club Organizer'), eventController.scanTicket);

router.put('/:id', authenticate, requireRole('Admin', 'Club Organizer', 'Faculty/Staff'), eventController.updateEvent);
router.patch('/:id/approval', authenticate, requireRole('Admin', 'Faculty/Staff'), eventController.approveEvent);
router.get('/:id/attendees', authenticate, requireRole('Admin', 'Club Organizer', 'Faculty/Staff'), eventController.getEventAttendees);

module.exports = router;
