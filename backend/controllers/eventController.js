const { Op } = require('sequelize');
const QRCode = require('qrcode');
const Event = require('../models/Event');
const Club = require('../models/Club');
const CampusLocation = require('../models/CampusLocation');
const EventTicket = require('../models/EventTicket');
const TurnstileAuditLog = require('../models/TurnstileAuditLog');
const User = require('../models/User');
const Role = require('../models/Role');

function extractTicketCode(input = '') {
  const trimmed = String(input).trim();
  if (!trimmed) return '';

  // 1. Direct ticket code
  if (/^TKT-\d+-\d+-\d+$/i.test(trimmed)) {
    return trimmed.toUpperCase();
  }

  // 2. Verification URL (?code=TKT-...)
  const urlMatch = trimmed.match(/[?&]code=(TKT-[A-Za-z0-9-]+)/i);
  if (urlMatch) return urlMatch[1].toUpperCase();

  // 3. Human-readable QR pass text ("Ticket: TKT-...") or any embedded TKT token
  const tokenMatch = trimmed.match(/(TKT-\d+-\d+-\d+)/i);
  if (tokenMatch) return tokenMatch[1].toUpperCase();

  // 4. Legacy JSON QR fallback
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed.ticketCode) return String(parsed.ticketCode).toUpperCase();
    } catch {
      // Ignore parse failure
    }
  }

  return trimmed;
}

const getEvents = async (req, res) => {
  try {
    const role = req.user?.Role?.Role_name;
    const includeAll =
      req.query.includeAll === 'true' &&
      ['Admin', 'Faculty/Staff', 'Club Organizer'].includes(role);

    const where = includeAll
      ? {}
      : { Status: { [Op.ne]: 'Cancelled' }, Approval_status: 'Approved' };

    const events = await Event.findAll({
      where,
      include: [
        { model: Club, attributes: ['Club_id', 'Club_name'] },
        { model: CampusLocation, attributes: ['Location_id', 'Name', 'Building_name', 'Floor_level'] },
        { model: User, as: 'Creator', attributes: ['User_id', 'Name', 'Email'] },
        { model: User, as: 'Approver', attributes: ['User_id', 'Name'] }
      ],
      order: [['Start_datetime', 'ASC']]
    });
    res.json(events);
  } catch (error) {
    console.error('Error fetching events:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

const createEvent = async (req, res) => {
  try {
    const { Club_id, Location_id, Title, Description, Start_datetime, End_datetime, Max_capacity } = req.body;
    if (!Club_id || !Location_id || !Title || !Description || !Start_datetime) {
      return res.status(400).json({ error: 'Club, venue, title, description, and start time are required' });
    }

    const start = new Date(Start_datetime);
    const end = End_datetime ? new Date(End_datetime) : new Date(start.getTime() + 2 * 60 * 60 * 1000);
    if (isNaN(start.getTime()) || isNaN(end.getTime()) || end <= start) {
      return res.status(400).json({ error: 'End time must be after start time' });
    }

    const clash = await Event.findOne({
      where: {
        Location_id: Number(Location_id),
        Status: { [Op.ne]: 'Cancelled' },
        Approval_status: { [Op.ne]: 'Rejected' },
        Start_datetime: { [Op.lt]: end },
        End_datetime: { [Op.gt]: start }
      }
    });
    if (clash) {
      return res.status(409).json({
        error: `Venue clash detected with "${clash.Title}" (${new Date(clash.Start_datetime).toLocaleString()})`
      });
    }

    const role = req.user.Role?.Role_name;
    const autoApprove = role === 'Admin' || role === 'Faculty/Staff';

    const newEvent = await Event.create({
      Club_id: Number(Club_id),
      Location_id: Number(Location_id),
      Created_by: req.user.User_id,
      Approved_by: autoApprove ? req.user.User_id : null,
      Title: Title.trim(),
      Description: Description.trim(),
      Start_datetime: start,
      End_datetime: end,
      Max_capacity: Number(Max_capacity || 100),
      Current_rsvps: 0,
      Status: 'Active',
      Approval_status: autoApprove ? 'Approved' : 'Pending'
    });

    const fullEvent = await Event.findByPk(newEvent.Event_id, {
      include: [
        { model: Club, attributes: ['Club_id', 'Club_name'] },
        { model: CampusLocation, attributes: ['Location_id', 'Name', 'Building_name', 'Floor_level'] }
      ]
    });

    res.status(201).json({
      message: autoApprove ? 'Event published to campus registry' : 'Event submitted for Faculty/Admin approval',
      event: fullEvent
    });
  } catch (error) {
    console.error('Error creating event:', error);
    res.status(500).json({ error: 'Internal server error creating event' });
  }
};

const updateEvent = async (req, res) => {
  try {
    const { id } = req.params;
    const event = await Event.findByPk(id);
    if (!event) return res.status(404).json({ error: 'Event not found' });

    const role = req.user.Role?.Role_name;
    if (role !== 'Admin' && event.Created_by !== req.user.User_id) {
      return res.status(403).json({ error: 'Only an Admin or the event creator can edit this event' });
    }

    const { Title, Description, Location_id, Start_datetime, End_datetime, Max_capacity, Status } = req.body;
    if (Status && !['Active', 'Rescheduled', 'Cancelled'].includes(Status)) {
      return res.status(400).json({ error: 'Invalid event status' });
    }

    const nextLocId = Location_id !== undefined ? Number(Location_id) : event.Location_id;
    const nextStart = Start_datetime ? new Date(Start_datetime) : new Date(event.Start_datetime);
    const nextEnd = End_datetime ? new Date(End_datetime) : new Date(event.End_datetime);
    const nextStatus = Status || event.Status;

    if (isNaN(nextStart.getTime()) || isNaN(nextEnd.getTime()) || nextEnd <= nextStart) {
      return res.status(400).json({ error: 'End time must be after start time' });
    }

    if (nextStatus !== 'Cancelled') {
      const clash = await Event.findOne({
        where: {
          Event_id: { [Op.ne]: event.Event_id },
          Location_id: nextLocId,
          Status: { [Op.ne]: 'Cancelled' },
          Approval_status: { [Op.ne]: 'Rejected' },
          Start_datetime: { [Op.lt]: nextEnd },
          End_datetime: { [Op.gt]: nextStart }
        }
      });
      if (clash) {
        return res.status(409).json({
          error: `Venue clash detected with "${clash.Title}" (${new Date(clash.Start_datetime).toLocaleString()})`
        });
      }
    }

    await event.update({
      Title: Title !== undefined ? Title.trim() : event.Title,
      Description: Description !== undefined ? Description.trim() : event.Description,
      Location_id: nextLocId,
      Start_datetime: nextStart,
      End_datetime: nextEnd,
      Max_capacity: Max_capacity !== undefined ? Number(Max_capacity) : event.Max_capacity,
      Status: nextStatus
    });

    const updated = await Event.findByPk(event.Event_id, {
      include: [
        { model: Club, attributes: ['Club_id', 'Club_name'] },
        { model: CampusLocation, attributes: ['Location_id', 'Name', 'Building_name', 'Floor_level'] }
      ]
    });
    res.json(updated);
  } catch (error) {
    console.error('Error updating event:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

const approveEvent = async (req, res) => {
  try {
    const { id } = req.params;
    const { Approval_status } = req.body;
    if (!['Approved', 'Rejected', 'Pending'].includes(Approval_status)) {
      return res.status(400).json({ error: 'Approval_status must be Approved, Rejected, or Pending' });
    }
    if (!req.user.Admin || !req.user.Admin.can_approve_events) {
      return res.status(403).json({ error: 'Admin does not have event approval privilege' });
    }

    const event = await Event.findByPk(id);
    if (!event) return res.status(404).json({ error: 'Event not found' });

    event.Approval_status = Approval_status;
    event.Approved_by = Approval_status === 'Approved' ? req.user.User_id : null;
    await event.save();

    res.json({ message: `Event ${Approval_status.toLowerCase()}`, event });
  } catch (error) {
    console.error('Error approving event:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

const rsvpEvent = async (req, res) => {
  try {
    const { Event_id } = req.body;
    const User_id = req.user.User_id;

    if (!Event_id) {
      return res.status(400).json({ error: 'Event ID is required' });
    }

    const event = await Event.findByPk(Event_id, {
      include: [
        { model: Club, attributes: ['Club_name'] },
        { model: CampusLocation, attributes: ['Name', 'Building_name', 'Floor_level'] }
      ]
    });
    if (!event) return res.status(404).json({ error: 'Event not found' });
    if (event.Approval_status !== 'Approved' || event.Status === 'Cancelled') {
      return res.status(400).json({ error: 'Event is not open for RSVP' });
    }

    const existingTicket = await EventTicket.findOne({
      where: {
        Event_id,
        User_id,
        RSVP_status: { [Op.in]: ['Confirmed', 'Waitlisted'] }
      }
    });
    if (existingTicket) {
      return res.status(200).json({ message: 'You already hold a pass for this event', ticket: existingTicket, event });
    }

    const isFull = event.Current_rsvps >= event.Max_capacity;
    const rsvpStatus = isFull ? 'Waitlisted' : 'Confirmed';

    const randomSuffix = Math.floor(1000 + Math.random() * 9000);
    const ticketCode = `TKT-${Event_id}-${User_id}-${randomSuffix}`;
    const eventDateStr = new Date(event.Start_datetime).toLocaleString('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short'
    });
    const venueStr = event.CampusLocation
      ? `${event.CampusLocation.Name} (${event.CampusLocation.Floor_level})`
      : 'Ahmedabad University Campus';

    // Clean, human-readable pass text (replaces raw JSON when scanned on a phone camera)
    const qrReadableText = [
      'CAMPUSSYNC ADMISSION PASS',
      `Ticket: ${ticketCode}`,
      `Holder: ${req.user.Name} (${req.user.Role?.Role_name || 'Student'})`,
      `Event: ${event.Title}`,
      `Venue: ${venueStr}`,
      `Date: ${eventDateStr}`,
      `Status: ${rsvpStatus}`
    ].join('\n');

    const qrDataUrl = await QRCode.toDataURL(qrReadableText, {
      margin: 2,
      width: 320
    });

    const ticket = await EventTicket.create({
      Event_id,
      User_id,
      Ticket_code: ticketCode,
      QR_payload: qrDataUrl,
      RSVP_status: rsvpStatus
    });

    if (!isFull) {
      event.Current_rsvps += 1;
      await event.save();
    }

    res.status(201).json({
      message: isFull ? 'Event full — added to waitlist' : 'RSVP successful',
      ticket,
      event
    });
  } catch (error) {
    console.error('Error in RSVP:', error);
    res.status(500).json({ error: 'Internal server error during RSVP' });
  }
};

const getMyTickets = async (req, res) => {
  try {
    const tickets = await EventTicket.findAll({
      where: { User_id: req.user.User_id, RSVP_status: { [Op.ne]: 'Cancelled' } },
      include: [
        {
          model: Event,
          include: [
            { model: Club, attributes: ['Club_name'] },
            { model: CampusLocation, attributes: ['Name', 'Building_name', 'Floor_level'] }
          ]
        }
      ],
      order: [['Booked_at', 'DESC']]
    });
    res.json(tickets);
  } catch (error) {
    console.error('Error fetching tickets:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

const cancelTicket = async (req, res) => {
  try {
    const { ticketId } = req.params;
    const ticket = await EventTicket.findByPk(ticketId);
    if (!ticket) return res.status(404).json({ error: 'Ticket not found' });

    if (ticket.User_id !== req.user.User_id && req.user.Role?.Role_name !== 'Admin') {
      return res.status(403).json({ error: 'Unauthorized to cancel this ticket' });
    }
    if (ticket.RSVP_status === 'Cancelled') {
      return res.status(400).json({ error: 'Ticket already cancelled' });
    }

    const wasConfirmed = ticket.RSVP_status === 'Confirmed';
    ticket.RSVP_status = 'Cancelled';
    await ticket.save();

    if (wasConfirmed) {
      const event = await Event.findByPk(ticket.Event_id);
      if (event) {
        event.Current_rsvps = Math.max(0, event.Current_rsvps - 1);
        const waitlisted = await EventTicket.findOne({
          where: { Event_id: event.Event_id, RSVP_status: 'Waitlisted' },
          order: [['Booked_at', 'ASC']]
        });
        if (waitlisted) {
          waitlisted.RSVP_status = 'Confirmed';
          await waitlisted.save();
          event.Current_rsvps += 1;
        }
        await event.save();
      }
    }

    res.json({ message: 'Ticket cancelled successfully' });
  } catch (error) {
    console.error('Error cancelling ticket:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

const verifyPassPublic = async (req, res) => {
  try {
    const code = extractTicketCode(req.params.ticketCode);
    const ticket = await EventTicket.findOne({
      where: { Ticket_code: code },
      include: [
        {
          model: User,
          attributes: ['Name'],
          include: [{ model: Role, attributes: ['Role_name'] }]
        },
        {
          model: Event,
          attributes: ['Event_id', 'Title', 'Start_datetime', 'End_datetime', 'Status', 'Approval_status'],
          include: [
            { model: Club, attributes: ['Club_name'] },
            { model: CampusLocation, attributes: ['Name', 'Building_name', 'Floor_level'] }
          ]
        }
      ]
    });

    if (!ticket) {
      return res.status(404).json({
        valid: false,
        statusLabel: 'INVALID PASS',
        error: 'Ticket code not found in CampusSync registry'
      });
    }

    let statusLabel = 'VALID PASS';
    let valid = true;
    if (ticket.RSVP_status === 'Cancelled' || ticket.Event?.Status === 'Cancelled') {
      statusLabel = 'CANCELLED';
      valid = false;
    } else if (ticket.RSVP_status === 'Waitlisted') {
      statusLabel = 'WAITLISTED';
      valid = false;
    } else if (ticket.Checked_in) {
      statusLabel = 'ALREADY CHECKED IN';
    }

    res.json({
      valid,
      statusLabel,
      Ticket_code: ticket.Ticket_code,
      RSVP_status: ticket.RSVP_status,
      Checked_in: ticket.Checked_in,
      Check_in_time: ticket.Check_in_time,
      Booked_at: ticket.Booked_at,
      attendeeName: ticket.User?.Name,
      attendeeRole: ticket.User?.Role?.Role_name || 'Student',
      event: ticket.Event
    });
  } catch (error) {
    console.error('Error verifying pass:', error);
    res.status(500).json({ error: 'Internal server error verifying pass' });
  }
};

const getEventAttendees = async (req, res) => {
  try {
    const { id } = req.params;
    const tickets = await EventTicket.findAll({
      where: { Event_id: id },
      include: [{ model: User, attributes: ['User_id', 'Name', 'Email'] }],
      order: [['Booked_at', 'DESC']]
    });
    res.json(tickets);
  } catch (error) {
    console.error('Error fetching attendees:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

const scanTicket = async (req, res) => {
  try {
    const { ticketCode, gateName: rawGateName } = req.body;
    const gateName = (rawGateName || 'Main Turnstile Gate #1').trim();
    if (!ticketCode || !String(ticketCode).trim()) {
      return res.status(400).json({ valid: false, error: 'Ticket code is required' });
    }

    const rawCode = extractTicketCode(ticketCode);

    const ticket = await EventTicket.findOne({
      where: { Ticket_code: rawCode },
      include: [
        { model: User, attributes: ['User_id', 'Name', 'Email'], include: [{ model: Role, attributes: ['Role_name'] }] },
        { model: Event, attributes: ['Event_id', 'Title', 'Status', 'Approval_status'] }
      ]
    });

    if (!ticket) {
      await TurnstileAuditLog.create({
        ticket_id: null,
        scanned_by: req.user.User_id,
        gate_name: gateName,
        access_result: 'Rejected'
      });
      return res.status(404).json({
        valid: false,
        code: rawCode,
        error: 'Unrecognized or unregistered ticket token'
      });
    }

    if (ticket.RSVP_status !== 'Confirmed' || ticket.Event?.Status === 'Cancelled' || ticket.Event?.Approval_status !== 'Approved') {
      await TurnstileAuditLog.create({
        ticket_id: ticket.Ticket_id,
        scanned_by: req.user.User_id,
        gate_name: gateName,
        access_result: 'Rejected'
      });
      return res.status(400).json({
        valid: false,
        code: rawCode,
        error: `Ticket not valid for entry (RSVP: ${ticket.RSVP_status}, Event: ${ticket.Event?.Status})`
      });
    }

    if (ticket.Checked_in) {
      await TurnstileAuditLog.create({
        ticket_id: ticket.Ticket_id,
        scanned_by: req.user.User_id,
        gate_name: gateName,
        access_result: 'Rejected'
      });
      return res.status(409).json({
        valid: false,
        code: rawCode,
        error: `Duplicate scan: already checked in at ${new Date(ticket.Check_in_time).toLocaleTimeString()}`
      });
    }

    ticket.Checked_in = true;
    ticket.Check_in_time = new Date();
    await ticket.save();

    await TurnstileAuditLog.create({
      ticket_id: ticket.Ticket_id,
      scanned_by: req.user.User_id,
      gate_name: gateName,
      access_result: 'Granted'
    });

    res.json({
      valid: true,
      code: ticket.Ticket_code,
      attendee: ticket.User?.Name,
      role: ticket.User?.Role?.Role_name || 'Student',
      event: ticket.Event?.Title,
      gateName,
      time: ticket.Check_in_time.toLocaleTimeString(),
      status: 'Admitted'
    });
  } catch (error) {
    console.error('Error scanning ticket:', error);
    res.status(500).json({ valid: false, error: 'Internal server error during scan' });
  }
};

const getAuditLogs = async (req, res) => {
  try {
    const logs = await TurnstileAuditLog.findAll({
      include: [
        {
          model: EventTicket,
          required: false,
          include: [
            { model: User, attributes: ['Name', 'Email'] },
            { model: Event, attributes: ['Title'] }
          ]
        },
        { model: User, as: 'Scanner', attributes: ['Name'] }
      ],
      order: [['scanned_at', 'DESC']],
      limit: 50
    });
    res.json(logs);
  } catch (error) {
    console.error('Error fetching audit logs:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

module.exports = {
  getEvents,
  createEvent,
  updateEvent,
  approveEvent,
  rsvpEvent,
  getMyTickets,
  cancelTicket,
  verifyPassPublic,
  getEventAttendees,
  scanTicket,
  getAuditLogs
};
