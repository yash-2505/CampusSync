const express = require('express');
const rateLimit = require('express-rate-limit');
const router = express.Router();
const authController = require('../controllers/authController');
const { authenticate } = require('../middleware/auth');
const {
  registerSchema,
  loginSchema,
  verifyEmailSchema,
  resendVerificationSchema,
  cancelRegistrationSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  changePasswordSchema,
  validate
} = require('../utils/validation');

const authAttemptLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts. Please try again in 15 minutes.' }
});

const otpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many verification code requests. Please try again later.' }
});

router.post('/register', otpLimiter, validate(registerSchema), authController.register);
router.post('/cancel-registration', authAttemptLimiter, validate(cancelRegistrationSchema), authController.cancelRegistration);
router.post('/verify-email', authAttemptLimiter, validate(verifyEmailSchema), authController.verifyEmail);
router.post('/resend-verification', otpLimiter, validate(resendVerificationSchema), authController.resendVerification);
router.post('/login', authAttemptLimiter, validate(loginSchema), authController.login);
router.post('/refresh', authController.refresh);
router.post('/logout', authController.logout);

router.get('/me', authenticate, authController.getMe);
router.post('/logout-all', authenticate, authController.logoutAll);
router.get('/sessions', authenticate, authController.listSessions);
router.delete('/sessions/:id', authenticate, authController.revokeSession);
router.post('/change-password', authenticate, validate(changePasswordSchema), authController.changePassword);

router.post('/forgot-password', otpLimiter, validate(forgotPasswordSchema), authController.forgotPassword);
router.post('/reset-password', authAttemptLimiter, validate(resetPasswordSchema), authController.resetPassword);

module.exports = router;
