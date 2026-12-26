const crypto = require('crypto');
const { Op } = require('sequelize');
const sequelize = require('../config/database');
const env = require('../config/env');
const Event = require('../models/Event');
const Club = require('../models/Club');
const CampusLocation = require('../models/CampusLocation');
const EventTicket = require('../models/EventTicket');
const PaymentOrder = require('../models/PaymentOrder');
const TurnstileAuditLog = require('../models/TurnstileAuditLog');
const User = require('../models/User');
const Role = require('../models/Role');
const {
  generateTicketCode,
  generateQrJti,
  generateMerchantTxnRef,
  verifyQrToken,
  extractPassInput,
  buildSignedPassQr,
  buildUpiPaymentUri,
  buildUpiQrDataUrl,
  parseAllowedRoles
} = require('../utils/tickets');
const { sendTicketConfirmationEmail } = require('../utils/mailer');
const {
  isRazorpayConfigured,
  getRazorpayClient,
  isUserAuthorizedForEvent,
  expireStaleSeatHolds
} = require('./paymentController');
const { UPI_VPA_REGEX } = require('../utils/validation');

const VALID_ROLES = ['Student', 'Faculty/Staff', 'Club Organizer', 'Visitor', 'Admin'];
const CAMPUS_STAFF_ROLES = ['Admin', 'Faculty/Staff', 'Club Organizer'];
const PASS_ELIGIBLE_ROLES = ['Student', 'Visitor'];

function isCampusStaffRole(roleName) {
  return CAMPUS_STAFF_ROLES.includes(roleName);
}

async function claimSeatAtomically(eventId, transaction) {
  await sequelize.query(
    'UPDATE Events SET Current_rsvps = Current_rsvps + 1 WHERE Event_id = :eventId AND Current_rsvps < Max_capacity',
    { replacements: { eventId }, transaction }
  );
  const [rows] = await sequelize.query('SELECT changes() AS ch', { transaction });
  return Number(rows?.[0]?.ch || 0) === 1;
}

function normalizeEventPaymentFields(body, fallbackEvent = null) {
  const paymentModeRaw = body.payment_mode || (body.is_paid ? 'UPI_MANUAL' : (fallbackEvent?.payment_mode || 'FREE'));
  const payment_mode = ['FREE', 'RAZORPAY_TEST', 'UPI_MANUAL'].includes(paymentModeRaw) ? paymentModeRaw : 'FREE';

  let ticket_price_paise = fallbackEvent?.ticket_price_paise ?? 0;
  if (body.ticket_price_paise !== undefined && body.ticket_price_paise !== '') {
    ticket_price_paise = Math.max(0, Math.round(Number(body.ticket_price_paise)));
  } else if (body.ticket_price_inr !== undefined && body.ticket_price_inr !== '') {
    ticket_price_paise = Math.max(0, Math.round(Number(body.ticket_price_inr) * 100));
  }

  const is_paid = payment_mode !== 'FREE' && ticket_price_paise > 0;
  const resolvedMode = is_paid ? payment_mode : 'FREE';
  const resolvedPrice = is_paid ? ticket_price_paise : 0;

  if (is_paid && resolvedPrice < 100) {
    return { error: 'Paid tickets must be at least ₹1.00 (100 paise).' };
  }

  const upi_vpa = body.upi_vpa !== undefined ? String(body.upi_vpa).trim() : (fallbackEvent?.upi_vpa || null);
  if (resolvedMode === 'UPI_MANUAL') {
    const activeVpa = upi_vpa || env.DEFAULT_UPI_VPA;
    if (!activeVpa || !UPI_VPA_REGEX.test(activeVpa)) {
      return { error: 'Provide a valid UPI ID (e.g. clubname@upi) for Direct UPI QR events.' };
    }
  }

  // Campus staff always have open access; passes are issued to Students & Visitors
  const allowedRolesArr = [...VALID_ROLES];

  return {
    is_paid,
    ticket_price_paise: resolvedPrice,
    currency: 'INR',
    payment_mode: resolvedMode,
    upi_vpa: resolvedMode === 'UPI_MANUAL' ? (upi_vpa || env.DEFAULT_UPI_VPA || null) : null,
    upi_payee_name:
      body.upi_payee_name !== undefined
        ? String(body.upi_payee_name).trim().slice(0, 100) || null
        : (fallbackEvent?.upi_payee_name || env.DEFAULT_UPI_PAYEE_NAME),
    upi_is_merchant: Boolean(body.upi_is_merchant ?? fallbackEvent?.upi_is_merchant ?? false),
    upi_merchant_code: body.upi_merchant_code ? String(body.upi_merchant_code).trim().slice(0, 10) : (fallbackEvent?.upi_merchant_code || null),
    allowed_roles: JSON.stringify(allowedRolesArr),
    refund_policy: body.refund_policy !== undefined ? String(body.refund_policy).trim().slice(0, 1000) : (fallbackEvent?.refund_policy || null)
  };
}

const getEvents = async (req, res) => {
  try {
    await expireStaleSeatHolds();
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
        { model: Club, attributes: ['Club_id', 'Club_name', 'Lead_user_id'] },
        { model: CampusLocation, attributes: ['Location_id', 'Name', 'Building_name', 'Floor_level'] },
        { model: User, as: 'Creator', attributes: ['User_id', 'Name', 'Email'] },
        { model: User, as: 'Approver', attributes: ['User_id', 'Name'] }
      ],
      order: [['Start_datetime', 'ASC']]
    });
    const isStaffUser = isCampusStaffRole(role);
    const enriched = events.map((evt) => {
      const json = evt.toJSON();
      const eventIsPaid = Boolean(json.is_paid) && json.payment_mode !== 'FREE' && Number(json.ticket_price_paise) > 0;
      return {
        ...json,
        staff_open_access: isStaffUser,
        requires_pass: !isStaffUser,
        is_complimentary_for_user: Boolean(isStaffUser && eventIsPaid),
        effective_price_paise: isStaffUser ? 0 : (eventIsPaid ? Number(json.ticket_price_paise) : 0)
      };
    });
    res.json(enriched);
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

    const role = req.user.Role?.Role_name;
    const club = await Club.findByPk(Number(Club_id));
    if (!club || club.Status !== 'Approved') {
      return res.status(404).json({ error: 'Approved hosting club not found' });
    }
    if (role === 'Club Organizer' && club.Lead_user_id !== req.user.User_id) {
      return res.status(403).json({ error: 'You can only publish events for clubs you lead.' });
    }

    const venueLoc = await CampusLocation.findByPk(Number(Location_id));
    if (!venueLoc) {
      return res.status(404).json({ error: 'Selected campus venue not found' });
    }

    const start = new Date(Start_datetime);
    const end = End_datetime ? new Date(End_datetime) : new Date(start.getTime() + 2 * 60 * 60 * 1000);
    if (isNaN(start.getTime()) || isNaN(end.getTime()) || end <= start) {
      return res.status(400).json({ error: 'End time must be after start time' });
    }
    if (end <= new Date()) {
      return res.status(400).json({ error: 'End time must be in the future' });
    }

    const paymentFields = normalizeEventPaymentFields(req.body);
    if (paymentFields.error) {
      return res.status(400).json({ error: paymentFields.error });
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
      Max_capacity: Math.max(1, Number(Max_capacity || 100)),
      Current_rsvps: 0,
      Status: 'Active',
      Approval_status: autoApprove ? 'Approved' : 'Pending',
      ...paymentFields
    });

    const fullEvent = await Event.findByPk(newEvent.Event_id, {
      include: [
        { model: Club, attributes: ['Club_id', 'Club_name', 'Lead_user_id'] },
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
    const event = await Event.findByPk(id, {
      include: [{ model: Club, attributes: ['Club_id', 'Lead_user_id'] }]
    });
    if (!event) return res.status(404).json({ error: 'Event not found' });

    if (!isUserAuthorizedForEvent(req.user, event)) {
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
    if (nextStatus !== 'Cancelled' && nextEnd <= new Date()) {
      return res.status(400).json({ error: 'End time must be in the future for active or rescheduled events' });
    }
    if (Max_capacity !== undefined && Number(Max_capacity) < Number(event.Current_rsvps || 0)) {
      return res.status(400).json({
        error: `Capacity cannot be lowered below current booked passes (${event.Current_rsvps}).`
      });
    }

    const paymentFields = normalizeEventPaymentFields(req.body, event);
    if (paymentFields.error) {
      return res.status(400).json({ error: paymentFields.error });
    }

    const paymentConfigChanged =
      paymentFields.payment_mode !== event.payment_mode ||
      Number(paymentFields.ticket_price_paise) !== Number(event.ticket_price_paise) ||
      Boolean(paymentFields.is_paid) !== Boolean(event.is_paid);

    if (paymentConfigChanged) {
      const existingOrderCount = await PaymentOrder.count({
        where: {
          event_id: event.Event_id,
          status: { [Op.in]: ['Created', 'PendingVerification', 'Paid'] }
        }
      });
      if (existingOrderCount > 0) {
        return res.status(409).json({
          error: 'Cannot change ticket price or payment mode after bookings or payment orders have been created.'
        });
      }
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
      Max_capacity: Max_capacity !== undefined ? Math.max(1, Number(Max_capacity)) : event.Max_capacity,
      Status: nextStatus,
      ...paymentFields
    });

    const updated = await Event.findByPk(event.Event_id, {
      include: [
        { model: Club, attributes: ['Club_id', 'Club_name', 'Lead_user_id'] },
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

/**
 * Unified atomic multi-role booking handler (replaces Student-only rsvpEvent).
 * - Free events: atomic seat claim -> Confirmed + signed QR (or Waitlisted if full).
 * - Paid events: atomic 10-min seat hold -> PendingPayment + PaymentOrder
 *   (Razorpay Test Mode OR ₹0 Direct NPCI UPI QR + 12-digit UTR).
 */
const bookEvent = async (req, res) => {
  try {
    await expireStaleSeatHolds();

    const eventId = Number(req.validatedBody?.Event_id || req.body?.Event_id);
    const idempotencyKey = req.validatedBody?.idempotencyKey || crypto.randomUUID();
    const userId = req.user.User_id;
    const userRole = req.user.Role?.Role_name || 'Student';

    if (!eventId) {
      return res.status(400).json({ error: 'Event ID is required' });
    }

    const eventPreview = await Event.findByPk(eventId, {
      include: [
        { model: Club, attributes: ['Club_id', 'Club_name', 'Lead_user_id'] },
        { model: CampusLocation, attributes: ['Location_id', 'Name', 'Building_name', 'Floor_level'] }
      ]
    });
    if (!eventPreview) return res.status(404).json({ error: 'Event not found' });
    if (eventPreview.Approval_status !== 'Approved' || eventPreview.Status === 'Cancelled') {
      return res.status(400).json({ error: 'Event is not open for booking' });
    }
    if (new Date(eventPreview.End_datetime) <= new Date()) {
      return res.status(400).json({ error: 'This event has already ended' });
    }

    const allowedRoles = parseAllowedRoles(eventPreview.allowed_roles);
    if (isCampusStaffRole(userRole)) {
      return res.status(400).json({
        error: 'Campus staff have open access to all events — passes are only issued for Students and Visitors.',
        staffOpenAccess: true
      });
    }
    if (!PASS_ELIGIBLE_ROLES.includes(userRole) || !allowedRoles.includes(userRole)) {
      return res.status(403).json({
        error: `Event passes are only available to: ${PASS_ELIGIBLE_ROLES.join(', ')}`
      });
    }

    // Check existing active/pending/waitlisted ticket
    const existingTicket = await EventTicket.findOne({
      where: {
        Event_id: eventId,
        User_id: userId,
        RSVP_status: { [Op.in]: ['PendingPayment', 'Confirmed', 'Waitlisted'] }
      },
      include: [{ model: PaymentOrder, required: false }]
    });

    if (existingTicket) {
      if (existingTicket.RSVP_status === 'PendingPayment' && existingTicket.PaymentOrder) {
        const ord = existingTicket.PaymentOrder;
        let upi = null;
        if (ord.provider === 'UPI_MANUAL') {
          const vpa = eventPreview.upi_vpa || env.DEFAULT_UPI_VPA;
          const payeeName = eventPreview.upi_payee_name || env.DEFAULT_UPI_PAYEE_NAME;
          if (vpa) {
            const upiUri = buildUpiPaymentUri({
              vpa,
              payeeName,
              amountPaise: ord.amount_paise,
              merchantTxnRef: ord.merchant_txn_ref,
              isMerchant: Boolean(eventPreview.upi_is_merchant),
              merchantCode: eventPreview.upi_merchant_code || null
            });
            upi = { upiUri, upiQrDataUrl: await buildUpiQrDataUrl(upiUri), upiVpa: vpa, payeeName };
          }
        }
        return res.status(200).json({
          message: 'You already have an active seat hold — complete payment to confirm your pass.',
          requiresPayment: true,
          order: ord,
          ticket: existingTicket,
          event: eventPreview,
          razorpayConfigured: isRazorpayConfigured(),
          razorpayKeyId: isRazorpayConfigured() ? env.RAZORPAY_KEY_ID : null,
          upi
        });
      }
      return res.status(200).json({
        message: 'You already hold a pass for this event',
        ticket: existingTicket,
        event: eventPreview
      });
    }

    const isPaidEvent =
      Boolean(eventPreview.is_paid) &&
      eventPreview.payment_mode !== 'FREE' &&
      Number(eventPreview.ticket_price_paise) > 0;

    // --- FREE EVENT PATH (Students & Visitors) ---
    if (!isPaidEvent) {
      const txResult = await sequelize.transaction(async (t) => {
        const claimedSeat = await claimSeatAtomically(eventId, t);
        const rsvpStatus = claimedSeat ? 'Confirmed' : 'Waitlisted';

        const code = generateTicketCode();
        const jti = generateQrJti();
        const { qrDataUrl } = await buildSignedPassQr({ jti, code, eventId });

        const ticket = await EventTicket.create(
          {
            Event_id: eventId,
            User_id: userId,
            order_id: null,
            Ticket_code: code,
            qr_token_jti: jti,
            QR_payload: qrDataUrl,
            amount_paise: 0,
            RSVP_status: rsvpStatus
          },
          { transaction: t }
        );

        return { ticket, rsvpStatus, claimedSeat };
      });

      const venue = eventPreview.CampusLocation
        ? `${eventPreview.CampusLocation.Name} (${eventPreview.CampusLocation.Floor_level})`
        : 'Ahmedabad University Campus';
      sendTicketConfirmationEmail({
        to: req.user.Email,
        name: req.user.Name,
        eventTitle: eventPreview.Title,
        venue,
        startDatetime: eventPreview.Start_datetime,
        ticketCode: txResult.ticket.Ticket_code,
        status: txResult.rsvpStatus,
        amountPaise: 0
      }).catch((err) => console.error('Free pass email failed:', err.message));

      return res.status(201).json({
        message: txResult.claimedSeat
          ? 'RSVP confirmed — signed QR pass ready.'
          : 'Event full — added to waitlist.',
        requiresPayment: false,
        complimentary: false,
        ticket: txResult.ticket,
        event: eventPreview
      });
    }

    // --- PAID EVENT PATH (Atomic 10-min Seat Hold) ---
    const provider = eventPreview.payment_mode === 'RAZORPAY_TEST' ? 'RAZORPAY_TEST' : 'UPI_MANUAL';
    if (provider === 'UPI_MANUAL' && !(eventPreview.upi_vpa || env.DEFAULT_UPI_VPA)) {
      return res.status(503).json({ error: 'Organizer has not configured a UPI ID for this paid event yet.' });
    }

    const holdExpiresAt = new Date(Date.now() + env.SEAT_HOLD_MINUTES * 60 * 1000);
    const merchantTxnRef = generateMerchantTxnRef();
    const amountPaise = Number(eventPreview.ticket_price_paise);

    const holdResult = await sequelize.transaction(async (t) => {
      const claimedSeat = await claimSeatAtomically(eventId, t);
      if (!claimedSeat) {
        return { soldOut: true };
      }

      const order = await PaymentOrder.create(
        {
          event_id: eventId,
          user_id: userId,
          merchant_txn_ref: merchantTxnRef,
          provider,
          amount_paise: amountPaise,
          currency: 'INR',
          status: 'Created',
          seat_hold_expires_at: holdExpiresAt,
          idempotency_key: idempotencyKey
        },
        { transaction: t }
      );

      const code = generateTicketCode();
      const jti = generateQrJti();
      // Placeholder pending QR (replaced with confirmed signed QR after payment verification)
      const { qrDataUrl } = await buildSignedPassQr({ jti, code, eventId });

      const ticket = await EventTicket.create(
        {
          Event_id: eventId,
          User_id: userId,
          order_id: order.order_id,
          Ticket_code: code,
          qr_token_jti: jti,
          QR_payload: qrDataUrl,
          amount_paise: amountPaise,
          RSVP_status: 'PendingPayment'
        },
        { transaction: t }
      );

      return { order, ticket };
    });

    if (holdResult.soldOut) {
      return res.status(409).json({ error: 'Sold out — no seats remaining for this paid event.' });
    }

    let upiDetails = null;
    if (provider === 'UPI_MANUAL') {
      const vpa = eventPreview.upi_vpa || env.DEFAULT_UPI_VPA;
      const payeeName = eventPreview.upi_payee_name || env.DEFAULT_UPI_PAYEE_NAME;
      const upiUri = buildUpiPaymentUri({
        vpa,
        payeeName,
        amountPaise,
        merchantTxnRef,
        isMerchant: Boolean(eventPreview.upi_is_merchant),
        merchantCode: eventPreview.upi_merchant_code || null
      });
      upiDetails = { upiUri, upiQrDataUrl: await buildUpiQrDataUrl(upiUri), upiVpa: vpa, payeeName };
    }

    let razorpayOrderId = null;
    const rzp = provider === 'RAZORPAY_TEST' ? getRazorpayClient() : null;
    if (rzp) {
      try {
        const rzpOrder = await rzp.orders.create({
          amount: amountPaise,
          currency: 'INR',
          receipt: merchantTxnRef,
          notes: { eventId: String(eventId), orderId: holdResult.order.order_id, userId: String(userId) }
        });
        razorpayOrderId = rzpOrder.id;
        await holdResult.order.update({ provider_order_id: rzpOrder.id });
      } catch (rzpErr) {
        console.error('Razorpay order creation failed:', rzpErr.message);
      }
    }

    return res.status(201).json({
      message: `Seat held for ${env.SEAT_HOLD_MINUTES} minutes. Complete payment to unlock your QR pass.`,
      requiresPayment: true,
      order: holdResult.order,
      ticket: holdResult.ticket,
      event: eventPreview,
      expiresAt: holdExpiresAt,
      razorpayConfigured: Boolean(rzp && razorpayOrderId),
      razorpayKeyId: rzp && razorpayOrderId ? env.RAZORPAY_KEY_ID : null,
      razorpayOrderId,
      upi: upiDetails
    });
  } catch (error) {
    if (error?.name === 'SequelizeUniqueConstraintError') {
      return res.status(409).json({ error: 'Duplicate booking request detected. Please refresh My Passes.' });
    }
    console.error('Error booking event:', error);
    return res.status(500).json({ error: 'Internal server error during booking' });
  }
};

const getMyTickets = async (req, res) => {
  try {
    await expireStaleSeatHolds();
    const tickets = await EventTicket.findAll({
      where: { User_id: req.user.User_id, RSVP_status: { [Op.ne]: 'Cancelled' } },
      include: [
        {
          model: Event,
          include: [
            { model: Club, attributes: ['Club_id', 'Club_name'] },
            { model: CampusLocation, attributes: ['Location_id', 'Name', 'Building_name', 'Floor_level'] }
          ]
        },
        {
          model: PaymentOrder,
          required: false,
          attributes: [
            'order_id',
            'merchant_txn_ref',
            'provider',
            'amount_paise',
            'currency',
            'status',
            'seat_hold_expires_at',
            'utr_reference',
            'rejection_reason'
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
    const ticket = await EventTicket.findByPk(ticketId, {
      include: [{ model: PaymentOrder, required: false }]
    });
    if (!ticket) return res.status(404).json({ error: 'Ticket not found' });

    if (ticket.User_id !== req.user.User_id && req.user.Role?.Role_name !== 'Admin') {
      return res.status(403).json({ error: 'Unauthorized to cancel this ticket' });
    }
    if (ticket.Checked_in) {
      return res.status(409).json({ error: 'Cannot cancel a ticket that has already been checked in at the gate.' });
    }
    if (['Cancelled', 'Refunded'].includes(ticket.RSVP_status)) {
      return res.status(400).json({ error: 'Ticket is already cancelled or refunded' });
    }

    const event = await Event.findByPk(ticket.Event_id, {
      include: [{ model: CampusLocation, attributes: ['Name', 'Floor_level'] }]
    });

    const outcome = await sequelize.transaction(async (t) => {
      const prevStatus = ticket.RSVP_status;
      const order = ticket.PaymentOrder;

      // Case 1: Unpaid seat hold
      if (prevStatus === 'PendingPayment') {
        await ticket.update({ RSVP_status: 'Cancelled' }, { transaction: t });
        if (order && ['Created', 'PendingVerification'].includes(order.status)) {
          await order.update({ status: 'Failed', rejection_reason: 'Cancelled by attendee' }, { transaction: t });
        }
        await sequelize.query(
          'UPDATE Events SET Current_rsvps = CASE WHEN Current_rsvps > 0 THEN Current_rsvps - 1 ELSE 0 END WHERE Event_id = :eventId',
          { replacements: { eventId: ticket.Event_id }, transaction: t }
        );
        return { message: 'Seat hold released.' };
      }

      // Case 2: Paid Confirmed ticket -> refund flow
      if (prevStatus === 'Confirmed' && order && order.status === 'Paid') {
        await ticket.update({ RSVP_status: 'Refunded' }, { transaction: t });
        let nextOrderStatus = 'RefundPending';
        const rzp = order.provider === 'RAZORPAY_TEST' ? getRazorpayClient() : null;
        if (rzp && order.provider_payment_id) {
          try {
            await rzp.payments.refund(order.provider_payment_id, { amount: order.amount_paise });
            nextOrderStatus = 'Refunded';
          } catch (err) {
            console.error('Razorpay test refund failed, queued RefundPending:', err.message);
          }
        }
        await order.update({ status: nextOrderStatus }, { transaction: t });
        await sequelize.query(
          'UPDATE Events SET Current_rsvps = CASE WHEN Current_rsvps > 0 THEN Current_rsvps - 1 ELSE 0 END WHERE Event_id = :eventId',
          { replacements: { eventId: ticket.Event_id }, transaction: t }
        );
        return {
          message:
            nextOrderStatus === 'Refunded'
              ? 'Ticket cancelled and test refund processed.'
              : 'Ticket cancelled. Organizer refund is now marked Refund Pending.'
        };
      }

      // Case 3: Free ticket
      await ticket.update({ RSVP_status: 'Cancelled' }, { transaction: t });
      let promotedUser = null;
      let promotedTicket = null;

      if (prevStatus === 'Confirmed' && event) {
        await sequelize.query(
          'UPDATE Events SET Current_rsvps = CASE WHEN Current_rsvps > 0 THEN Current_rsvps - 1 ELSE 0 END WHERE Event_id = :eventId',
          { replacements: { eventId: event.Event_id }, transaction: t }
        );

        // Only auto-promote waitlisted tickets on FREE events (never bypass payment!)
        if (!event.is_paid || event.payment_mode === 'FREE') {
          const waitlisted = await EventTicket.findOne({
            where: { Event_id: event.Event_id, RSVP_status: 'Waitlisted' },
            include: [{ model: User, attributes: ['User_id', 'Name', 'Email'] }],
            order: [['Booked_at', 'ASC']],
            transaction: t
          });
          if (waitlisted) {
            const newJti = generateQrJti();
            const { qrDataUrl } = await buildSignedPassQr({
              jti: newJti,
              code: waitlisted.Ticket_code,
              eventId: event.Event_id
            });
            await waitlisted.update(
              { RSVP_status: 'Confirmed', qr_token_jti: newJti, QR_payload: qrDataUrl },
              { transaction: t }
            );
            await sequelize.query(
              'UPDATE Events SET Current_rsvps = Current_rsvps + 1 WHERE Event_id = :eventId',
              { replacements: { eventId: event.Event_id }, transaction: t }
            );
            promotedUser = waitlisted.User;
            promotedTicket = waitlisted;
          }
        }
      }

      return { message: 'Ticket cancelled successfully.', promotedUser, promotedTicket };
    });

    if (outcome.promotedUser?.Email && outcome.promotedTicket) {
      const venue = event?.CampusLocation
        ? `${event.CampusLocation.Name} (${event.CampusLocation.Floor_level})`
        : 'Ahmedabad University Campus';
      sendTicketConfirmationEmail({
        to: outcome.promotedUser.Email,
        name: outcome.promotedUser.Name,
        eventTitle: event.Title,
        venue,
        startDatetime: event.Start_datetime,
        ticketCode: outcome.promotedTicket.Ticket_code,
        status: 'Confirmed',
        amountPaise: 0
      }).catch((err) => console.error('Waitlist promotion email failed:', err.message));
    }

    return res.json({ message: outcome.message });
  } catch (error) {
    console.error('Error cancelling ticket:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

/**
 * Privacy-safe ticket verification.
 * Accepts signed ?token=v1... (preferred) or legacy :ticketCode.
 * Strips attendee PII unless caller is Admin, owning Club Organizer/Creator, or ticket owner.
 */
const verifyPassPublic = async (req, res) => {
  try {
    const rawInput = req.query.token || req.params.ticketCode || req.query.code || '';
    const { token, code } = extractPassInput(rawInput);

    let signatureVerified = false;
    let lookupCode = code;
    let lookupJti = null;

    if (token) {
      const verified = verifyQrToken(token);
      if (!verified) {
        return res.status(400).json({
          valid: false,
          signatureVerified: false,
          statusLabel: 'TAMPERED / INVALID SIGNATURE',
          error: 'QR token signature verification failed.'
        });
      }
      signatureVerified = true;
      lookupCode = verified.code;
      lookupJti = verified.jti;
    }

    if (!lookupCode) {
      return res.status(400).json({ valid: false, error: 'Ticket token or code is required' });
    }

    const ticket = await EventTicket.findOne({
      where: { Ticket_code: lookupCode },
      include: [
        {
          model: User,
          attributes: ['User_id', 'Name'],
          include: [{ model: Role, attributes: ['Role_name'] }]
        },
        {
          model: Event,
          attributes: ['Event_id', 'Title', 'Created_by', 'Club_id', 'Start_datetime', 'End_datetime', 'Status', 'Approval_status', 'is_paid', 'ticket_price_paise'],
          include: [
            { model: Club, attributes: ['Club_id', 'Club_name', 'Lead_user_id'] },
            { model: CampusLocation, attributes: ['Location_id', 'Name', 'Building_name', 'Floor_level'] }
          ]
        }
      ]
    });

    if (!ticket) {
      return res.status(404).json({
        valid: false,
        signatureVerified,
        statusLabel: 'INVALID PASS',
        error: 'Ticket not found in CampusSync registry'
      });
    }

    // If a signed token was presented for a ticket whose QR was rotated (e.g. waitlist promotion), reject old token
    if (lookupJti && ticket.qr_token_jti && lookupJti !== ticket.qr_token_jti) {
      return res.status(400).json({
        valid: false,
        signatureVerified: false,
        statusLabel: 'OUTDATED PASS QR',
        error: 'This QR code was superseded. Open My Passes to display the latest QR code.'
      });
    }

    let statusLabel = 'VALID PASS';
    let valid = true;
    if (ticket.RSVP_status === 'Cancelled' || ticket.RSVP_status === 'Refunded' || ticket.Event?.Status === 'Cancelled') {
      statusLabel = ticket.RSVP_status === 'Refunded' ? 'REFUNDED' : 'CANCELLED';
      valid = false;
    } else if (ticket.RSVP_status === 'PendingPayment') {
      statusLabel = 'PAYMENT PENDING';
      valid = false;
    } else if (ticket.RSVP_status === 'Waitlisted') {
      statusLabel = 'WAITLISTED';
      valid = false;
    } else if (ticket.Checked_in) {
      statusLabel = 'ALREADY CHECKED IN';
    }

    const canSeePii = Boolean(
      req.user &&
      (req.user.User_id === ticket.User_id || isUserAuthorizedForEvent(req.user, ticket.Event))
    );

    const response = {
      valid,
      signatureVerified,
      statusLabel,
      Ticket_code: ticket.Ticket_code,
      RSVP_status: ticket.RSVP_status,
      Checked_in: ticket.Checked_in,
      Check_in_time: ticket.Check_in_time,
      Booked_at: ticket.Booked_at,
      event: ticket.Event,
      piiVisible: canSeePii
    };

    if (canSeePii) {
      response.attendeeName = ticket.User?.Name;
      response.attendeeRole = ticket.User?.Role?.Role_name || 'Student';
    }

    return res.json(response);
  } catch (error) {
    console.error('Error verifying pass:', error);
    return res.status(500).json({ error: 'Internal server error verifying pass' });
  }
};

const getEventAttendees = async (req, res) => {
  try {
    const { id } = req.params;
    const event = await Event.findByPk(id, {
      include: [{ model: Club, attributes: ['Club_id', 'Lead_user_id'] }]
    });
    if (!event) return res.status(404).json({ error: 'Event not found' });

    const role = req.user.Role?.Role_name;
    if (role !== 'Admin' && role !== 'Faculty/Staff' && !isUserAuthorizedForEvent(req.user, event)) {
      return res.status(403).json({ error: 'You can only view attendees for events you host or lead.' });
    }

    const tickets = await EventTicket.findAll({
      where: { Event_id: id },
      include: [
        { model: User, attributes: ['User_id', 'Name', 'Email', 'College_id'] },
        { model: PaymentOrder, required: false, attributes: ['status', 'provider', 'amount_paise', 'utr_reference'] }
      ],
      order: [['Booked_at', 'DESC']]
    });
    return res.json(tickets);
  } catch (error) {
    console.error('Error fetching attendees:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

/**
 * Club-scoped atomic gate check-in.
 * Rejects tampered HMAC tokens, unauthorized organizers, unpaid passes, and simultaneous double-scans.
 */
const scanTicket = async (req, res) => {
  try {
    const { ticketCode, gateName: rawGateName } = req.body;
    const gateName = String(rawGateName || 'Main Turnstile Gate #1').trim().slice(0, 50);
    if (!ticketCode || !String(ticketCode).trim()) {
      return res.status(400).json({ valid: false, error: 'Ticket code or QR token is required' });
    }

    const { token, code } = extractPassInput(ticketCode);
    let lookupCode = code;
    let lookupJti = null;

    if (token) {
      const verified = verifyQrToken(token);
      if (!verified) {
        await TurnstileAuditLog.create({
          ticket_id: null,
          scanned_by: req.user.User_id,
          gate_name: gateName,
          access_result: 'Rejected'
        });
        return res.status(400).json({ valid: false, error: 'Invalid or tampered QR signature.' });
      }
      lookupCode = verified.code;
      lookupJti = verified.jti;
    }

    const ticket = await EventTicket.findOne({
      where: { Ticket_code: lookupCode },
      include: [
        { model: User, attributes: ['User_id', 'Name', 'Email'], include: [{ model: Role, attributes: ['Role_name'] }] },
        {
          model: Event,
          attributes: ['Event_id', 'Title', 'Created_by', 'Club_id', 'Status', 'Approval_status'],
          include: [{ model: Club, attributes: ['Club_id', 'Lead_user_id'] }]
        }
      ]
    });

    if (!ticket) {
      await TurnstileAuditLog.create({
        ticket_id: null,
        scanned_by: req.user.User_id,
        gate_name: gateName,
        access_result: 'Rejected'
      });
      return res.status(404).json({ valid: false, code: lookupCode, error: 'Unrecognized ticket token' });
    }

    if (!isUserAuthorizedForEvent(req.user, ticket.Event)) {
      return res.status(403).json({
        valid: false,
        error: 'You are only authorized to scan tickets for events owned by your club.'
      });
    }

    if (lookupJti && ticket.qr_token_jti && lookupJti !== ticket.qr_token_jti) {
      await TurnstileAuditLog.create({
        ticket_id: ticket.Ticket_id,
        scanned_by: req.user.User_id,
        gate_name: gateName,
        access_result: 'Rejected'
      });
      return res.status(400).json({ valid: false, error: 'Outdated QR code — attendee must show latest QR pass.' });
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
        code: lookupCode,
        error: `Ticket not valid for entry (Status: ${ticket.RSVP_status}, Event: ${ticket.Event?.Status})`
      });
    }

    // Atomic conditional UPDATE prevents double-entry race condition on concurrent scans
    const now = new Date();
    const [updatedCount] = await EventTicket.update(
      { Checked_in: true, Check_in_time: now },
      { where: { Ticket_id: ticket.Ticket_id, RSVP_status: 'Confirmed', Checked_in: false } }
    );

    if (updatedCount === 0) {
      await TurnstileAuditLog.create({
        ticket_id: ticket.Ticket_id,
        scanned_by: req.user.User_id,
        gate_name: gateName,
        access_result: 'Rejected'
      });
      const fresh = await EventTicket.findByPk(ticket.Ticket_id, { attributes: ['Check_in_time'] });
      return res.status(409).json({
        valid: false,
        code: lookupCode,
        error: `Duplicate scan: already checked in${fresh?.Check_in_time ? ` at ${new Date(fresh.Check_in_time).toLocaleTimeString()}` : ''}`
      });
    }

    await TurnstileAuditLog.create({
      ticket_id: ticket.Ticket_id,
      scanned_by: req.user.User_id,
      gate_name: gateName,
      access_result: 'Granted'
    });

    return res.json({
      valid: true,
      code: ticket.Ticket_code,
      attendee: ticket.User?.Name,
      role: ticket.User?.Role?.Role_name || 'Student',
      event: ticket.Event?.Title,
      gateName,
      time: now.toLocaleTimeString(),
      status: 'Admitted'
    });
  } catch (error) {
    console.error('Error scanning ticket:', error);
    return res.status(500).json({ valid: false, error: 'Internal server error during scan' });
  }
};

const getAuditLogs = async (req, res) => {
  try {
    const isAdmin = req.user.Role?.Role_name === 'Admin';
    const logs = await TurnstileAuditLog.findAll({
      include: [
        {
          model: EventTicket,
          required: false,
          include: [
            { model: User, attributes: ['Name', 'Email'] },
            {
              model: Event,
              attributes: ['Event_id', 'Title', 'Created_by', 'Club_id'],
              include: [{ model: Club, attributes: ['Lead_user_id'] }]
            }
          ]
        },
        { model: User, as: 'Scanner', attributes: ['User_id', 'Name'] }
      ],
      order: [['scanned_at', 'DESC']],
      limit: 100
    });

    const scoped = isAdmin
      ? logs
      : logs.filter((log) => log.scanned_by === req.user.User_id || isUserAuthorizedForEvent(req.user, log.EventTicket?.Event));

    return res.json(scoped.slice(0, 50));
  } catch (error) {
    console.error('Error fetching audit logs:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

module.exports = {
  getEvents,
  createEvent,
  updateEvent,
  approveEvent,
  bookEvent,
  rsvpEvent: bookEvent,
  getMyTickets,
  cancelTicket,
  verifyPassPublic,
  getEventAttendees,
  scanTicket,
  getAuditLogs
};
