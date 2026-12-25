const crypto = require('crypto');
const Razorpay = require('razorpay');
const { Op } = require('sequelize');
const sequelize = require('../config/database');
const env = require('../config/env');
const Event = require('../models/Event');
const Club = require('../models/Club');
const CampusLocation = require('../models/CampusLocation');
const EventTicket = require('../models/EventTicket');
const PaymentOrder = require('../models/PaymentOrder');
const PaymentWebhookEvent = require('../models/PaymentWebhookEvent');
const User = require('../models/User');
const {
  generateQrJti,
  buildSignedPassQr,
  buildUpiPaymentUri,
  buildUpiQrDataUrl
} = require('../utils/tickets');
const {
  sendTicketConfirmationEmail,
  sendPaymentRejectedEmail
} = require('../utils/mailer');

let razorpayClient = null;

function isRazorpayConfigured() {
  return Boolean(
    env.RAZORPAY_KEY_ID &&
    env.RAZORPAY_KEY_SECRET &&
    !env.RAZORPAY_KEY_ID.includes('your_')
  );
}

function getRazorpayClient() {
  if (!isRazorpayConfigured()) return null;
  if (!razorpayClient) {
    razorpayClient = new Razorpay({
      key_id: env.RAZORPAY_KEY_ID,
      key_secret: env.RAZORPAY_KEY_SECRET
    });
  }
  return razorpayClient;
}

function isUserAuthorizedForEvent(user, event) {
  if (!user || !event) return false;
  if (user.Role?.Role_name === 'Admin') return true;
  if (event.Created_by === user.User_id) return true;
  if (event.Club && event.Club.Lead_user_id === user.User_id) return true;
  return false;
}

function verifyHmacHex(message, secret, providedHex) {
  if (!secret || typeof providedHex !== 'string') return false;
  const expected = crypto.createHmac('sha256', secret).update(message).digest('hex');
  if (expected.length !== providedHex.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(providedHex, 'hex'));
  } catch {
    return false;
  }
}

/**
 * Releases expired unpaid seat holds (`status = 'Created'` ONLY).
 * Never expires `PendingVerification` UTR submissions awaiting organizer review.
 */
async function expireStaleSeatHolds() {
  const now = new Date();
  let expiredCount = 0;

  try {
    const staleOrders = await PaymentOrder.findAll({
      where: {
        status: 'Created',
        seat_hold_expires_at: { [Op.lt]: now }
      }
    });

    for (const stale of staleOrders) {
      await sequelize.transaction(async (t) => {
        const [updatedOrders] = await PaymentOrder.update(
          { status: 'Expired' },
          {
            where: {
              order_id: stale.order_id,
              status: 'Created',
              seat_hold_expires_at: { [Op.lt]: now }
            },
            transaction: t
          }
        );
        if (updatedOrders === 0) return;

        const [cancelledTickets] = await EventTicket.update(
          { RSVP_status: 'Cancelled' },
          {
            where: { order_id: stale.order_id, RSVP_status: 'PendingPayment' },
            transaction: t
          }
        );

        if (cancelledTickets > 0) {
          await sequelize.query(
            'UPDATE Events SET Current_rsvps = CASE WHEN Current_rsvps > 0 THEN Current_rsvps - 1 ELSE 0 END WHERE Event_id = :eventId',
            { replacements: { eventId: stale.event_id }, transaction: t }
          );
        }
        expiredCount += 1;
      });
    }
  } catch (err) {
    console.error('Seat-hold expiry sweep error:', err.message);
  }

  return expiredCount;
}

async function confirmPaidOrderTransaction({ orderId, providerPaymentId = null, verifierId = null }) {
  const result = await sequelize.transaction(async (t) => {
    const order = await PaymentOrder.findByPk(orderId, {
      include: [
        {
          model: Event,
          include: [
            { model: Club, attributes: ['Club_id', 'Club_name', 'Lead_user_id'] },
            { model: CampusLocation, attributes: ['Location_id', 'Name', 'Building_name', 'Floor_level'] }
          ]
        },
        { model: User, as: 'Buyer', attributes: ['User_id', 'Name', 'Email'] }
      ],
      transaction: t
    });

    if (!order) return { error: 'Order not found', status: 404 };
    if (order.status === 'Paid') {
      const existingTicket = await EventTicket.findOne({ where: { order_id: order.order_id }, transaction: t });
      return { alreadyPaid: true, order, ticket: existingTicket, event: order.Event };
    }
    if (!['Created', 'PendingVerification'].includes(order.status)) {
      return { error: `Order cannot be confirmed from status "${order.status}"`, status: 409 };
    }

    const ticket = await EventTicket.findOne({ where: { order_id: order.order_id }, transaction: t });
    if (!ticket) return { error: 'Linked ticket not found', status: 404 };

    const freshJti = generateQrJti();
    const { qrDataUrl } = await buildSignedPassQr({
      jti: freshJti,
      code: ticket.Ticket_code,
      eventId: order.event_id
    });

    await order.update(
      {
        status: 'Paid',
        provider_payment_id: providerPaymentId || order.provider_payment_id,
        verified_by: verifierId || order.verified_by,
        verified_at: new Date(),
        rejection_reason: null
      },
      { transaction: t }
    );

    await ticket.update(
      {
        RSVP_status: 'Confirmed',
        qr_token_jti: freshJti,
        QR_payload: qrDataUrl,
        amount_paise: order.amount_paise
      },
      { transaction: t }
    );

    return { order, ticket, event: order.Event, buyer: order.Buyer };
  });

  if (!result.error && !result.alreadyPaid && result.buyer?.Email) {
    const venue = result.event?.CampusLocation
      ? `${result.event.CampusLocation.Name} (${result.event.CampusLocation.Floor_level})`
      : 'Ahmedabad University Campus';
    sendTicketConfirmationEmail({
      to: result.buyer.Email,
      name: result.buyer.Name,
      eventTitle: result.event?.Title || 'CampusSync Event',
      venue,
      startDatetime: result.event?.Start_datetime,
      ticketCode: result.ticket.Ticket_code,
      status: 'Confirmed',
      amountPaise: result.order.amount_paise
    }).catch((err) => console.error('Ticket email failed:', err.message));
  }

  return result;
}

const getPaymentConfig = (_req, res) => {
  return res.json({
    razorpayConfigured: isRazorpayConfigured(),
    razorpayKeyId: isRazorpayConfigured() ? env.RAZORPAY_KEY_ID : null,
    razorpayTestMode: env.RAZORPAY_KEY_ID.startsWith('rzp_test_'),
    defaultUpiConfigured: Boolean(env.DEFAULT_UPI_VPA),
    seatHoldMinutes: env.SEAT_HOLD_MINUTES
  });
};

const getOrderCheckoutDetails = async (req, res) => {
  try {
    await expireStaleSeatHolds();
    const { orderId } = req.params;
    const order = await PaymentOrder.findByPk(orderId, {
      include: [
        {
          model: Event,
          include: [
            { model: Club, attributes: ['Club_id', 'Club_name', 'Lead_user_id'] },
            { model: CampusLocation, attributes: ['Location_id', 'Name', 'Building_name', 'Floor_level'] }
          ]
        },
        { model: EventTicket }
      ]
    });

    if (!order) return res.status(404).json({ error: 'Order not found' });
    if (order.user_id !== req.user.User_id && !isUserAuthorizedForEvent(req.user, order.Event)) {
      return res.status(403).json({ error: 'Unauthorized to view this order' });
    }

    let upiDetails = null;
    if (order.provider === 'UPI_MANUAL') {
      const vpa = order.Event?.upi_vpa || env.DEFAULT_UPI_VPA;
      const payeeName = order.Event?.upi_payee_name || env.DEFAULT_UPI_PAYEE_NAME;
      if (vpa) {
        const upiUri = buildUpiPaymentUri({
          vpa,
          payeeName,
          amountPaise: order.amount_paise,
          merchantTxnRef: order.merchant_txn_ref,
          isMerchant: Boolean(order.Event?.upi_is_merchant),
          merchantCode: order.Event?.upi_merchant_code || null
        });
        const upiQrDataUrl = await buildUpiQrDataUrl(upiUri);
        upiDetails = { upiUri, upiQrDataUrl, upiVpa: vpa, payeeName };
      }
    }

    return res.json({
      order,
      ticket: order.EventTicket,
      event: order.Event,
      razorpayConfigured: isRazorpayConfigured(),
      razorpayKeyId: isRazorpayConfigured() ? env.RAZORPAY_KEY_ID : null,
      upi: upiDetails
    });
  } catch (error) {
    console.error('Get Order Checkout Error:', error);
    return res.status(500).json({ error: 'Failed to load checkout details' });
  }
};

const verifyRazorpayPayment = async (req, res) => {
  try {
    if (!isRazorpayConfigured()) {
      return res.status(503).json({ error: 'Razorpay Test Mode keys are not configured on the server.' });
    }

    const { order_id, razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.validatedBody;
    const order = await PaymentOrder.findByPk(order_id);
    if (!order) return res.status(404).json({ error: 'Payment order not found' });
    if (order.user_id !== req.user.User_id) {
      return res.status(403).json({ error: 'You cannot verify another user’s payment order' });
    }
    if (order.provider !== 'RAZORPAY_TEST') {
      return res.status(400).json({ error: 'Order is not a Razorpay checkout order' });
    }
    if (order.provider_order_id && order.provider_order_id !== razorpay_order_id) {
      return res.status(400).json({ error: 'Razorpay order ID mismatch' });
    }

    const isValidSig = verifyHmacHex(
      `${razorpay_order_id}|${razorpay_payment_id}`,
      env.RAZORPAY_KEY_SECRET,
      razorpay_signature
    );
    if (!isValidSig) {
      return res.status(400).json({ error: 'Invalid payment signature verification failed.' });
    }

    const confirmed = await confirmPaidOrderTransaction({
      orderId: order.order_id,
      providerPaymentId: razorpay_payment_id
    });
    if (confirmed.error) {
      return res.status(confirmed.status || 400).json({ error: confirmed.error });
    }

    return res.json({
      message: 'Payment verified! Your admission pass is confirmed.',
      order: confirmed.order,
      ticket: confirmed.ticket,
      event: confirmed.event
    });
  } catch (error) {
    console.error('Razorpay Verify Error:', error);
    return res.status(500).json({ error: 'Failed to verify Razorpay payment' });
  }
};

const handleRazorpayWebhook = async (req, res) => {
  try {
    const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from(JSON.stringify(req.body || {}));
    const signature = String(req.headers['x-razorpay-signature'] || '');
    const eventIdHeader = String(req.headers['x-razorpay-event-id'] || '');

    if (!env.RAZORPAY_WEBHOOK_SECRET) {
      return res.status(503).json({ error: 'Webhook secret not configured' });
    }

    const signatureValid = verifyHmacHex(rawBody, env.RAZORPAY_WEBHOOK_SECRET, signature);
    let payload;
    try {
      payload = JSON.parse(rawBody.toString('utf8'));
    } catch {
      return res.status(400).json({ error: 'Invalid JSON webhook body' });
    }

    const providerEventId = eventIdHeader || crypto.createHash('sha256').update(rawBody).digest('hex');
    const eventType = String(payload?.event || 'unknown');

    const existing = await PaymentWebhookEvent.findOne({ where: { provider_event_id: providerEventId } });
    if (existing) {
      return res.json({ status: 'duplicate_ignored' });
    }

    await PaymentWebhookEvent.create({
      provider: 'RAZORPAY_TEST',
      provider_event_id: providerEventId,
      event_type: eventType,
      signature_valid: signatureValid,
      payload_json: rawBody.toString('utf8').slice(0, 10000)
    });

    if (!signatureValid) {
      return res.status(401).json({ error: 'Invalid webhook signature' });
    }

    const paymentEntity = payload?.payload?.payment?.entity;
    if (paymentEntity?.order_id) {
      const order = await PaymentOrder.findOne({ where: { provider_order_id: paymentEntity.order_id } });
      if (order) {
        if (eventType === 'payment.captured' || eventType === 'order.paid') {
          await confirmPaidOrderTransaction({
            orderId: order.order_id,
            providerPaymentId: paymentEntity.id
          });
        } else if (eventType === 'payment.failed' && order.status === 'Created') {
          await rejectOrderInternal({
            orderId: order.order_id,
            verifierId: null,
            reason: paymentEntity.error_description || 'Payment failed at gateway'
          });
        }
      }
    }

    return res.json({ status: 'ok' });
  } catch (error) {
    console.error('Razorpay Webhook Error:', error);
    return res.status(500).json({ error: 'Webhook processing error' });
  }
};

const submitUpiUtr = async (req, res) => {
  try {
    await expireStaleSeatHolds();
    const { order_id, utr_reference, payer_vpa } = req.validatedBody;

    const order = await PaymentOrder.findByPk(order_id);
    if (!order) return res.status(404).json({ error: 'Payment order not found' });
    if (order.user_id !== req.user.User_id) {
      return res.status(403).json({ error: 'You cannot submit a UTR for another user’s order' });
    }
    if (order.provider !== 'UPI_MANUAL') {
      return res.status(400).json({ error: 'This order does not use manual UPI verification' });
    }
    if (order.status === 'Expired') {
      return res.status(410).json({ error: 'Your 10-minute seat hold expired. Please start booking again.' });
    }
    if (order.status !== 'Created') {
      return res.status(409).json({ error: `Order is already in status "${order.status}"` });
    }

    const dupUtr = await PaymentOrder.findOne({
      where: {
        utr_reference,
        order_id: { [Op.ne]: order.order_id }
      }
    });
    if (dupUtr) {
      return res.status(409).json({ error: 'This 12-digit UTR number has already been submitted for another order.' });
    }

    await order.update({
      utr_reference,
      payer_vpa: payer_vpa || null,
      status: 'PendingVerification'
    });

    return res.json({
      message: 'UTR submitted! Your seat stays reserved while the organizer verifies your payment.',
      order
    });
  } catch (error) {
    console.error('Submit UTR Error:', error);
    return res.status(500).json({ error: 'Failed to submit UTR reference' });
  }
};

const listManagedOrders = async (req, res) => {
  try {
    await expireStaleSeatHolds();
    const isAdmin = req.user.Role?.Role_name === 'Admin';
    const { status, eventId } = req.query;

    const where = {};
    if (status && status !== 'All') where.status = status;
    if (eventId) where.event_id = Number(eventId);

    const orders = await PaymentOrder.findAll({
      where,
      include: [
        {
          model: Event,
          attributes: ['Event_id', 'Title', 'Created_by', 'Club_id', 'ticket_price_paise', 'payment_mode'],
          include: [{ model: Club, attributes: ['Club_id', 'Club_name', 'Lead_user_id'] }]
        },
        { model: User, as: 'Buyer', attributes: ['User_id', 'Name', 'Email', 'College_id'] },
        { model: User, as: 'Verifier', attributes: ['User_id', 'Name'] },
        { model: EventTicket, attributes: ['Ticket_id', 'Ticket_code', 'RSVP_status', 'Checked_in'] }
      ],
      order: [['created_at', 'DESC']],
      limit: 200
    });

    const filtered = isAdmin
      ? orders
      : orders.filter((o) => isUserAuthorizedForEvent(req.user, o.Event));

    return res.json(filtered);
  } catch (error) {
    console.error('List Managed Orders Error:', error);
    return res.status(500).json({ error: 'Failed to load payment orders' });
  }
};

async function rejectOrderInternal({ orderId, verifierId, reason }) {
  const result = await sequelize.transaction(async (t) => {
    const order = await PaymentOrder.findByPk(orderId, {
      include: [
        { model: Event, include: [{ model: Club, attributes: ['Club_id', 'Club_name', 'Lead_user_id'] }] },
        { model: User, as: 'Buyer', attributes: ['User_id', 'Name', 'Email'] }
      ],
      transaction: t
    });
    if (!order) return { error: 'Order not found', status: 404 };
    if (!['Created', 'PendingVerification'].includes(order.status)) {
      return { error: `Cannot reject order with status "${order.status}"`, status: 409 };
    }

    await order.update(
      {
        status: 'Failed',
        verified_by: verifierId || null,
        verified_at: new Date(),
        rejection_reason: reason || 'Payment could not be verified'
      },
      { transaction: t }
    );

    const [cancelledTickets] = await EventTicket.update(
      { RSVP_status: 'Cancelled' },
      { where: { order_id: order.order_id, RSVP_status: 'PendingPayment' }, transaction: t }
    );

    if (cancelledTickets > 0) {
      await sequelize.query(
        'UPDATE Events SET Current_rsvps = CASE WHEN Current_rsvps > 0 THEN Current_rsvps - 1 ELSE 0 END WHERE Event_id = :eventId',
        { replacements: { eventId: order.event_id }, transaction: t }
      );
    }

    return { order, buyer: order.Buyer, event: order.Event };
  });

  if (!result.error && result.buyer?.Email) {
    sendPaymentRejectedEmail({
      to: result.buyer.Email,
      name: result.buyer.Name,
      eventTitle: result.event?.Title || 'CampusSync Event',
      ref: result.order.utr_reference || result.order.merchant_txn_ref,
      reason
    }).catch((err) => console.error('Rejection email failed:', err.message));
  }

  return result;
}

const approveOrder = async (req, res) => {
  try {
    const { orderId } = req.params;
    const order = await PaymentOrder.findByPk(orderId, {
      include: [{ model: Event, include: [{ model: Club, attributes: ['Lead_user_id'] }] }]
    });
    if (!order) return res.status(404).json({ error: 'Order not found' });
    if (!isUserAuthorizedForEvent(req.user, order.Event)) {
      return res.status(403).json({ error: 'Unauthorized to approve orders for this event' });
    }

    const result = await confirmPaidOrderTransaction({
      orderId: order.order_id,
      verifierId: req.user.User_id
    });
    if (result.error) return res.status(result.status || 400).json({ error: result.error });

    return res.json({
      message: 'Payment approved and signed QR pass issued.',
      order: result.order,
      ticket: result.ticket
    });
  } catch (error) {
    console.error('Approve Order Error:', error);
    return res.status(500).json({ error: 'Failed to approve payment order' });
  }
};

const rejectOrder = async (req, res) => {
  try {
    const { orderId } = req.params;
    const { rejection_reason } = req.validatedBody;
    const order = await PaymentOrder.findByPk(orderId, {
      include: [{ model: Event, include: [{ model: Club, attributes: ['Lead_user_id'] }] }]
    });
    if (!order) return res.status(404).json({ error: 'Order not found' });
    if (!isUserAuthorizedForEvent(req.user, order.Event)) {
      return res.status(403).json({ error: 'Unauthorized to reject orders for this event' });
    }

    const result = await rejectOrderInternal({
      orderId: order.order_id,
      verifierId: req.user.User_id,
      reason: rejection_reason
    });
    if (result.error) return res.status(result.status || 400).json({ error: result.error });

    return res.json({
      message: 'Order rejected and held seat released.',
      order: result.order
    });
  } catch (error) {
    console.error('Reject Order Error:', error);
    return res.status(500).json({ error: 'Failed to reject order' });
  }
};

const markOrderRefunded = async (req, res) => {
  try {
    const { orderId } = req.params;
    const order = await PaymentOrder.findByPk(orderId, {
      include: [{ model: Event, include: [{ model: Club, attributes: ['Lead_user_id'] }] }]
    });
    if (!order) return res.status(404).json({ error: 'Order not found' });
    if (!isUserAuthorizedForEvent(req.user, order.Event)) {
      return res.status(403).json({ error: 'Unauthorized to update refunds for this event' });
    }
    if (order.status !== 'RefundPending') {
      return res.status(409).json({ error: 'Only RefundPending orders can be marked Refunded' });
    }

    await order.update({
      status: 'Refunded',
      verified_by: req.user.User_id,
      verified_at: new Date()
    });
    return res.json({ message: 'Order marked as Refunded.', order });
  } catch (error) {
    console.error('Mark Refunded Error:', error);
    return res.status(500).json({ error: 'Failed to mark order refunded' });
  }
};

/**
 * Parses bank statement CSV lines, extracts 12-digit UTRs and rupee amounts,
 * matches against PendingVerification orders, and optionally auto-approves exact matches.
 */
const reconcileBankCsv = async (req, res) => {
  try {
    const { csvText, autoApprove } = req.validatedBody;
    const isAdmin = req.user.Role?.Role_name === 'Admin';

    const pendingOrders = await PaymentOrder.findAll({
      where: { status: 'PendingVerification', utr_reference: { [Op.ne]: null } },
      include: [{ model: Event, include: [{ model: Club, attributes: ['Lead_user_id'] }] }]
    });
    const scopedOrders = isAdmin
      ? pendingOrders
      : pendingOrders.filter((o) => isUserAuthorizedForEvent(req.user, o.Event));

    const byUtr = new Map(scopedOrders.map((o) => [String(o.utr_reference).trim(), o]));
    const lines = csvText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

    const matched = [];
    const amountMismatch = [];
    const approvedIds = [];

    for (const line of lines) {
      const utrMatch = line.match(/\b(\d{12})\b/);
      if (!utrMatch) continue;
      const utr = utrMatch[1];
      const order = byUtr.get(utr);
      if (!order) continue;

      const expectedRupees = Number((order.amount_paise / 100).toFixed(2));
      const numericMatches = line
        .replace(utr, ' ')
        .match(/\b\d+(?:\.\d{1,2})?\b/g) || [];
      const amountMatched = numericMatches.some((n) => Math.abs(Number(n) - expectedRupees) < 0.01);

      if (amountMatched) {
        matched.push({ order_id: order.order_id, merchant_txn_ref: order.merchant_txn_ref, utr, amount_rupees: expectedRupees });
        if (autoApprove) {
          const confirmed = await confirmPaidOrderTransaction({ orderId: order.order_id, verifierId: req.user.User_id });
          if (!confirmed.error) approvedIds.push(order.order_id);
        }
      } else {
        amountMismatch.push({ order_id: order.order_id, merchant_txn_ref: order.merchant_txn_ref, utr, expected_rupees: expectedRupees, line: line.slice(0, 120) });
      }
      byUtr.delete(utr);
    }

    return res.json({
      matchedCount: matched.length,
      approvedCount: approvedIds.length,
      mismatchCount: amountMismatch.length,
      matched,
      amountMismatch
    });
  } catch (error) {
    console.error('CSV Reconciliation Error:', error);
    return res.status(500).json({ error: 'Failed to reconcile bank CSV' });
  }
};

module.exports = {
  isRazorpayConfigured,
  getRazorpayClient,
  isUserAuthorizedForEvent,
  expireStaleSeatHolds,
  getPaymentConfig,
  getOrderCheckoutDetails,
  verifyRazorpayPayment,
  handleRazorpayWebhook,
  submitUpiUtr,
  listManagedOrders,
  approveOrder,
  rejectOrder,
  markOrderRefunded,
  reconcileBankCsv
};
