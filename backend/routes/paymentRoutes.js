const express = require('express');
const router = express.Router();
const paymentController = require('../controllers/paymentController');
const { authenticate, requireRole } = require('../middleware/auth');
const {
  razorpayVerifySchema,
  submitUtrSchema,
  rejectOrderSchema,
  reconcileCsvSchema,
  validate
} = require('../utils/validation');

router.get('/config', paymentController.getPaymentConfig);

router.get('/orders/:orderId/checkout', authenticate, paymentController.getOrderCheckoutDetails);
router.post('/razorpay/verify', authenticate, validate(razorpayVerifySchema), paymentController.verifyRazorpayPayment);
router.post('/upi/submit-utr', authenticate, validate(submitUtrSchema), paymentController.submitUpiUtr);

router.get('/orders', authenticate, requireRole('Admin', 'Club Organizer'), paymentController.listManagedOrders);
router.post('/orders/:orderId/approve', authenticate, requireRole('Admin', 'Club Organizer'), paymentController.approveOrder);
router.post('/orders/:orderId/reject', authenticate, requireRole('Admin', 'Club Organizer'), validate(rejectOrderSchema), paymentController.rejectOrder);
router.post('/orders/:orderId/mark-refunded', authenticate, requireRole('Admin', 'Club Organizer'), paymentController.markOrderRefunded);
router.post('/reconcile-csv', authenticate, requireRole('Admin', 'Club Organizer'), validate(reconcileCsvSchema), paymentController.reconcileBankCsv);

module.exports = router;
