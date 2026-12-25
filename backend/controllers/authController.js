const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { Op } = require('sequelize');
const sequelize = require('../config/database');
const env = require('../config/env');
const User = require('../models/User');
const Role = require('../models/Role');
const Admin = require('../models/Admin');
const PasswordReset = require('../models/PasswordReset');
const EmailVerification = require('../models/EmailVerification');
const PendingRegistration = require('../models/PendingRegistration');
const RefreshToken = require('../models/RefreshToken');
const {
  REFRESH_COOKIE_NAME,
  sha256,
  hmacOtp,
  timingSafeHexEqual,
  generateSixDigitOtp,
  clearRefreshCookie,
  issueRefreshSession,
  revokeAllUserSessions
} = require('../utils/tokens');
const { sendVerificationOtpEmail, sendPasswordResetOtpEmail } = require('../utils/mailer');

const OTP_TTL_MS = 15 * 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;
const MAX_FAILED_LOGINS = 5;
const LOCKOUT_MS = 15 * 60 * 1000;
const RESEND_COOLDOWN_MS = 60 * 1000;

// Dummy hash for constant-time comparison when user does not exist (reduces timing leaks)
const DUMMY_BCRYPT_HASH = bcrypt.hashSync('dummy_timing_defense_password_never_used', 10);

function formatUserPayload(user) {
  return {
    id: user.User_id,
    name: user.Name,
    email: user.Email,
    collegeId: user.College_id,
    phone: user.Phone,
    status: user.Status,
    emailVerified: Boolean(user.email_verified),
    lastLoginAt: user.last_login_at,
    role: user.Role?.Role_name || 'Student',
    adminProfile: user.Admin
      ? {
          admin_id: user.Admin.admin_id,
          department: user.Admin.Department,
          designation: user.Admin.Designation,
          can_approve_events: user.Admin.can_approve_events,
          can_modify_facilities: user.Admin.can_modify_facilities
        }
      : null
  };
}

function isOriginAllowed(req) {
  const origin = req.headers.origin;
  if (origin) {
    return env.CORS_ORIGINS.includes(origin.replace(/\/+$/, ''));
  }
  const referer = req.headers.referer;
  if (referer) {
    try {
      const refOrigin = new URL(referer).origin;
      return env.CORS_ORIGINS.includes(refOrigin);
    } catch {
      return false;
    }
  }
  return true;
}

function verifyCookieCsrf(req) {
  if (!isOriginAllowed(req)) return false;
  return String(req.headers['x-requested-with'] || '') === 'CampusSync';
}

async function purgeExpiredPendingRegistrations() {
  try {
    await PendingRegistration.destroy({
      where: { expiry_time: { [Op.lt]: new Date() } }
    });
  } catch (err) {
    console.error('Failed to purge expired pending registrations:', err.message);
  }
}

async function createLegacyVerificationOtp(user) {
  await EmailVerification.update(
    { invalidated_at: new Date() },
    { where: { user_id: user.User_id, consumed_at: null, invalidated_at: null } }
  );

  const otp = generateSixDigitOtp();
  await EmailVerification.create({
    user_id: user.User_id,
    otp_hash: hmacOtp('verify-email', user.User_id, otp),
    expiry_time: new Date(Date.now() + OTP_TTL_MS),
    attempts: 0
  });

  return sendVerificationOtpEmail({ to: user.Email, name: user.Name, otp });
}

/**
 * Stages signup data in Pending_Registrations (TTL 15 min) without touching Users.
 * Real User rows are created ONLY after email OTP verification succeeds.
 */
const register = async (req, res) => {
  try {
    await purgeExpiredPendingRegistrations();

    const { Name, Email, Password, Role_name, College_id, Phone } = req.validatedBody;
    const emailDomain = Email.split('@')[1]?.toLowerCase() || '';

    if (
      env.ALLOWED_CAMPUS_DOMAINS.length > 0 &&
      Role_name !== 'Visitor' &&
      !env.ALLOWED_CAMPUS_DOMAINS.includes(emailDomain)
    ) {
      return res.status(400).json({
        error: `Use an authorized campus email domain (${env.ALLOWED_CAMPUS_DOMAINS.join(', ')}) for ${Role_name} accounts.`
      });
    }

    const existingUser = await User.findOne({ where: { Email } });
    if (existingUser) {
      if (existingUser.Status === 'Rejected') {
        return res.status(409).json({
          error: 'An account with this email was previously denied. Please contact the Campus Administrator for review.'
        });
      }
      if (!existingUser.email_verified) {
        return res.status(409).json({
          error: 'This email is already registered but not verified yet. Please verify your email or request a new code.',
          code: 'EMAIL_NOT_VERIFIED',
          email: Email
        });
      }
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const normalizedCollegeId = College_id && College_id.trim() ? College_id.trim().toUpperCase() : null;
    if (normalizedCollegeId) {
      const existingCollege = await User.findOne({ where: { College_id: normalizedCollegeId } });
      if (existingCollege) {
        return res.status(409).json({ error: 'This College / Enrollment ID is already registered.' });
      }
      const pendingCollege = await PendingRegistration.findOne({
        where: {
          college_id: normalizedCollegeId,
          email: { [Op.ne]: Email },
          expiry_time: { [Op.gt]: new Date() }
        }
      });
      if (pendingCollege) {
        return res.status(409).json({
          error: 'This College / Enrollment ID is currently awaiting verification in another signup. Cancel that signup or wait 15 minutes.'
        });
      }
    }

    const role = await Role.findOne({ where: { Role_name } });
    if (!role) {
      return res.status(400).json({ error: 'Invalid role specified' });
    }

    // Replace any previous unverified draft for the same email so closed tabs never trap users
    await PendingRegistration.destroy({ where: { email: Email } });

    const pendingToken = crypto.randomBytes(32).toString('hex');
    const hashedPassword = await bcrypt.hash(Password, 12);
    const otp = generateSixDigitOtp();

    const pending = await PendingRegistration.create({
      pending_token_hash: sha256(pendingToken),
      role_id: role.Role_id,
      name: Name,
      email: Email,
      college_id: normalizedCollegeId,
      phone: Phone,
      password_hash: hashedPassword,
      otp_hash: hmacOtp('pending-verify-email', Email, otp),
      attempts: 0,
      expiry_time: new Date(Date.now() + OTP_TTL_MS),
      last_sent_at: new Date()
    });

    const mailResult = await sendVerificationOtpEmail({ to: Email, name: Name, otp });
    if (!mailResult.delivered) {
      await pending.destroy();
      return res.status(503).json({
        error: 'Could not deliver the verification email. No details were saved — please try again shortly.'
      });
    }

    return res.status(201).json({
      message: `We sent a 6-digit verification code to ${Email}. Enter it below to complete registration.`,
      requiresVerification: true,
      email: Email,
      pendingToken,
      role: Role_name
    });
  } catch (error) {
    console.error('Registration Error:', error);
    return res.status(500).json({ error: 'Internal server error during registration' });
  }
};

/**
 * Permanently deletes an unverified Pending_Registrations draft when a user cancels
 * or edits their registration details. Zero data remains in the database.
 */
const cancelRegistration = async (req, res) => {
  try {
    await purgeExpiredPendingRegistrations();
    const { pendingToken } = req.validatedBody;
    await PendingRegistration.destroy({
      where: { pending_token_hash: sha256(pendingToken) }
    });
    return res.json({ message: 'Registration cancelled. No details were saved.' });
  } catch (error) {
    console.error('Cancel Registration Error:', error);
    return res.status(500).json({ error: 'Failed to cancel registration' });
  }
};

const verifyEmail = async (req, res) => {
  try {
    await purgeExpiredPendingRegistrations();
    const { Email, OTP_Token } = req.validatedBody;

    // 1. Primary path: verify a staged Pending_Registrations record and promote to Users
    const pending = await PendingRegistration.findOne({
      where: { email: Email },
      include: [{ model: Role, attributes: ['Role_id', 'Role_name'] }]
    });

    if (pending) {
      if (new Date() > new Date(pending.expiry_time)) {
        await pending.destroy();
        return res.status(400).json({ error: 'Verification code expired and draft was discarded. Please register again.' });
      }
      if (pending.attempts >= MAX_OTP_ATTEMPTS) {
        await pending.destroy();
        return res.status(429).json({ error: 'Too many invalid attempts. Registration draft was discarded — please register again.' });
      }

      const expectedHash = hmacOtp('pending-verify-email', Email, OTP_Token);
      if (!timingSafeHexEqual(expectedHash, pending.otp_hash)) {
        pending.attempts += 1;
        if (pending.attempts >= MAX_OTP_ATTEMPTS) {
          await pending.destroy();
          return res.status(429).json({ error: 'Too many invalid attempts. Registration draft was discarded — please register again.' });
        }
        await pending.save();
        const remaining = MAX_OTP_ATTEMPTS - pending.attempts;
        return res.status(400).json({
          error: `Invalid verification code. ${remaining} attempt(s) remaining.`
        });
      }

      const roleName = pending.Role?.Role_name || 'Visitor';
      const initialStatus = roleName === 'Visitor' ? 'Active' : 'Pending';

      const createdUser = await sequelize.transaction(async (t) => {
        const dupEmail = await User.findOne({ where: { Email: pending.email }, transaction: t });
        if (dupEmail) {
          await pending.destroy({ transaction: t });
          return { conflict: 'An account with this email already exists.' };
        }
        if (pending.college_id) {
          const dupCollege = await User.findOne({ where: { College_id: pending.college_id }, transaction: t });
          if (dupCollege) {
            await pending.destroy({ transaction: t });
            return { conflict: 'This College / Enrollment ID is already registered.' };
          }
        }

        const user = await User.create(
          {
            Name: pending.name,
            Email: pending.email,
            Password: pending.password_hash,
            Role_id: pending.role_id,
            College_id: pending.college_id,
            Phone: pending.phone,
            Status: initialStatus,
            email_verified: true,
            email_verified_at: new Date(),
            token_version: 0
          },
          { transaction: t }
        );

        await pending.destroy({ transaction: t });
        return { user };
      });

      if (createdUser.conflict) {
        return res.status(409).json({ error: createdUser.conflict });
      }

      const message =
        initialStatus === 'Active'
          ? 'Email verified! Your Visitor account is now active — sign in to explore the campus map.'
          : roleName === 'Student'
            ? 'Email verified! Your Student registration is now waiting for Faculty/Staff (or Admin) approval.'
            : `Email verified! Your ${roleName} registration is now waiting for Campus Admin approval.`;

      return res.json({ message, status: initialStatus, role: roleName });
    }

    // 2. Fallback path for any legacy unverified Users row
    const user = await User.findOne({
      where: { Email },
      include: [{ model: Role, attributes: ['Role_name'] }]
    });

    if (!user) {
      return res.status(400).json({ error: 'No pending registration found for this email. Please register again.' });
    }
    if (user.email_verified) {
      return res.json({
        message:
          user.Status === 'Active'
            ? 'Email already verified. You can sign in.'
            : 'Email already verified. Your account is pending administrator approval.',
        status: user.Status
      });
    }

    const record = await EmailVerification.findOne({
      where: { user_id: user.User_id, consumed_at: null, invalidated_at: null },
      order: [['created_at', 'DESC']]
    });

    if (!record) {
      return res.status(400).json({ error: 'No active verification code found. Please request a new code.' });
    }
    if (new Date() > new Date(record.expiry_time)) {
      record.invalidated_at = new Date();
      await record.save();
      return res.status(400).json({ error: 'Verification code expired. Please request a new code.' });
    }
    if (record.attempts >= MAX_OTP_ATTEMPTS) {
      record.invalidated_at = new Date();
      await record.save();
      return res.status(429).json({ error: 'Too many invalid attempts. Request a new verification code.' });
    }

    const expectedHash = hmacOtp('verify-email', user.User_id, OTP_Token);
    if (!timingSafeHexEqual(expectedHash, record.otp_hash)) {
      record.attempts += 1;
      if (record.attempts >= MAX_OTP_ATTEMPTS) {
        record.invalidated_at = new Date();
      }
      await record.save();
      const remaining = Math.max(0, MAX_OTP_ATTEMPTS - record.attempts);
      return res.status(400).json({
        error: remaining > 0
          ? `Invalid verification code. ${remaining} attempt(s) remaining.`
          : 'Too many invalid attempts. Please request a new verification code.'
      });
    }

    const roleName = user.Role?.Role_name;
    record.consumed_at = new Date();
    await record.save();

    user.email_verified = true;
    user.email_verified_at = new Date();
    if (roleName === 'Visitor' && user.Status === 'Pending') {
      user.Status = 'Active';
    }
    await user.save();

    const message =
      user.Status === 'Active'
        ? 'Email verified! Your Visitor account is now active — sign in to explore the campus map.'
        : roleName === 'Student'
          ? 'Email verified! Your Student registration is now waiting for Faculty/Staff (or Admin) approval.'
          : `Email verified! Your ${roleName} registration is now waiting for Campus Admin approval.`;

    return res.json({ message, status: user.Status, role: roleName });
  } catch (error) {
    console.error('Verify Email Error:', error);
    return res.status(500).json({ error: 'Failed to verify email' });
  }
};

const resendVerification = async (req, res) => {
  try {
    await purgeExpiredPendingRegistrations();
    const { Email } = req.validatedBody;
    const genericMsg = 'If a pending registration exists for that email, a new verification code has been sent.';

    const pending = await PendingRegistration.findOne({ where: { email: Email } });
    if (pending) {
      if (Date.now() - new Date(pending.last_sent_at).getTime() < RESEND_COOLDOWN_MS) {
        return res.status(429).json({ error: 'Please wait 60 seconds before requesting another code.' });
      }
      const otp = generateSixDigitOtp();
      pending.otp_hash = hmacOtp('pending-verify-email', Email, otp);
      pending.attempts = 0;
      pending.expiry_time = new Date(Date.now() + OTP_TTL_MS);
      pending.last_sent_at = new Date();
      await pending.save();

      const mailResult = await sendVerificationOtpEmail({ to: Email, name: pending.name, otp });
      if (!mailResult.delivered) {
        return res.status(503).json({ error: 'Unable to send verification email right now. Try again shortly.' });
      }
      return res.json({ message: genericMsg });
    }

    const user = await User.findOne({ where: { Email } });
    if (!user || user.email_verified || user.Status === 'Rejected' || user.Status === 'Suspended') {
      return res.json({ message: genericMsg });
    }

    const latest = await EmailVerification.findOne({
      where: { user_id: user.User_id },
      order: [['created_at', 'DESC']]
    });
    if (latest && Date.now() - new Date(latest.created_at).getTime() < RESEND_COOLDOWN_MS) {
      return res.status(429).json({ error: 'Please wait 60 seconds before requesting another code.' });
    }

    const mailResult = await createLegacyVerificationOtp(user);
    if (!mailResult.delivered) {
      return res.status(503).json({ error: 'Unable to send verification email right now. Try again shortly.' });
    }

    return res.json({ message: genericMsg });
  } catch (error) {
    console.error('Resend Verification Error:', error);
    return res.status(500).json({ error: 'Failed to resend verification code' });
  }
};

const login = async (req, res) => {
  try {
    const { Email, Password } = req.validatedBody;

    const user = await User.findOne({
      where: { Email },
      include: [
        { model: Role, attributes: ['Role_name'] },
        { model: Admin, required: false }
      ]
    });

    if (!user) {
      await bcrypt.compare(Password, DUMMY_BCRYPT_HASH);
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    if (user.locked_until && new Date() < new Date(user.locked_until)) {
      const waitMins = Math.max(1, Math.ceil((new Date(user.locked_until).getTime() - Date.now()) / 60000));
      return res.status(429).json({
        error: `Account temporarily locked after repeated failed attempts. Try again in ${waitMins} minute(s).`
      });
    }

    const isMatch = await bcrypt.compare(Password, user.Password);
    if (!isMatch) {
      user.failed_login_attempts = (user.failed_login_attempts || 0) + 1;
      if (user.failed_login_attempts >= MAX_FAILED_LOGINS) {
        user.locked_until = new Date(Date.now() + LOCKOUT_MS);
        user.failed_login_attempts = 0;
      }
      await user.save();
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    if (!user.email_verified) {
      return res.status(403).json({
        error: 'Please verify your email address before signing in.',
        code: 'EMAIL_NOT_VERIFIED',
        email: user.Email
      });
    }
    if (user.Status === 'Suspended') {
      return res.status(403).json({
        error: 'Account suspended. Contact Campus Admin.',
        code: 'ACCOUNT_SUSPENDED'
      });
    }
    if (user.Status === 'Rejected') {
      const requestedRole = user.Role?.Role_name || 'user';
      return res.status(403).json({
        error: `Your request as ${requestedRole} has been denied.${user.rejection_reason ? ` Reason: ${user.rejection_reason}` : ''}`,
        code: 'ACCOUNT_REJECTED'
      });
    }
    if (user.Status === 'Pending') {
      const pendingMsg =
        user.Role?.Role_name === 'Student'
          ? 'Your account is pending Faculty/Staff (or Admin) approval.'
          : 'Your account is pending Campus Admin approval.';
      return res.status(403).json({
        error: pendingMsg,
        code: 'ACCOUNT_PENDING'
      });
    }

    user.failed_login_attempts = 0;
    user.locked_until = null;
    user.last_login_at = new Date();
    await user.save();

    const { accessToken, csrfToken } = await issueRefreshSession({ user, req, res });

    return res.json({
      accessToken,
      csrfToken,
      user: formatUserPayload(user)
    });
  } catch (error) {
    console.error('Login Error:', error);
    return res.status(500).json({ error: 'Internal server error during login' });
  }
};

const refresh = async (req, res) => {
  if (!verifyCookieCsrf(req)) {
    return res.status(403).json({ error: 'Invalid session refresh origin' });
  }

  const rawCookie = req.cookies?.[REFRESH_COOKIE_NAME];
  if (!rawCookie) {
    return res.status(401).json({ error: 'No active session' });
  }

  const tokenHash = sha256(rawCookie);

  try {
    const result = await sequelize.transaction(async (t) => {
      const existing = await RefreshToken.findOne({
        where: { token_hash: tokenHash },
        transaction: t
      });

      if (!existing) {
        return { error: 'Invalid session', status: 401 };
      }

      if (existing.revoked_at || existing.replaced_by_id) {
        await RefreshToken.update(
          { revoked_at: new Date() },
          { where: { family_id: existing.family_id, revoked_at: null }, transaction: t }
        );
        return { error: 'Session invalidated for security. Please sign in again.', status: 401 };
      }

      if (new Date() > new Date(existing.expires_at)) {
        existing.revoked_at = new Date();
        await existing.save({ transaction: t });
        return { error: 'Session expired. Please sign in again.', status: 401 };
      }

      const user = await User.findByPk(existing.user_id, {
        include: [
          { model: Role, attributes: ['Role_name'] },
          { model: Admin, required: false }
        ],
        transaction: t
      });

      if (!user || user.Status !== 'Active' || !user.email_verified) {
        existing.revoked_at = new Date();
        await existing.save({ transaction: t });
        return { error: 'Account is no longer active.', status: 401 };
      }

      const issued = await issueRefreshSession({
        user,
        req,
        res,
        familyId: existing.family_id,
        transaction: t
      });

      existing.revoked_at = new Date();
      existing.replaced_by_id = issued.record.id;
      await existing.save({ transaction: t });

      return {
        accessToken: issued.accessToken,
        csrfToken: issued.csrfToken,
        user: formatUserPayload(user)
      };
    });

    if (result.error) {
      clearRefreshCookie(res);
      return res.status(result.status || 401).json({ error: result.error });
    }

    return res.json(result);
  } catch (error) {
    console.error('Refresh Session Error:', error);
    clearRefreshCookie(res);
    return res.status(500).json({ error: 'Could not refresh session' });
  }
};

const logout = async (req, res) => {
  if (!verifyCookieCsrf(req)) {
    return res.status(403).json({ error: 'Invalid logout origin' });
  }

  try {
    const rawCookie = req.cookies?.[REFRESH_COOKIE_NAME];
    if (rawCookie) {
      const existing = await RefreshToken.findOne({ where: { token_hash: sha256(rawCookie) } });
      if (existing) {
        await RefreshToken.update(
          { revoked_at: new Date() },
          { where: { family_id: existing.family_id, revoked_at: null } }
        );
      }
    }
    clearRefreshCookie(res);
    return res.json({ message: 'Signed out successfully' });
  } catch (error) {
    console.error('Logout Error:', error);
    clearRefreshCookie(res);
    return res.status(500).json({ error: 'Error signing out' });
  }
};

const logoutAll = async (req, res) => {
  try {
    await sequelize.transaction(async (t) => {
      await User.increment('token_version', { by: 1, where: { User_id: req.user.User_id }, transaction: t });
      await revokeAllUserSessions(req.user.User_id, t);
    });
    clearRefreshCookie(res);
    return res.json({ message: 'Signed out from all devices.' });
  } catch (error) {
    console.error('Logout All Error:', error);
    return res.status(500).json({ error: 'Failed to sign out all devices' });
  }
};

const listSessions = async (req, res) => {
  try {
    const currentHash = req.cookies?.[REFRESH_COOKIE_NAME] ? sha256(req.cookies[REFRESH_COOKIE_NAME]) : null;
    const rows = await RefreshToken.findAll({
      where: {
        user_id: req.user.User_id,
        revoked_at: null,
        expires_at: { [Op.gt]: new Date() }
      },
      attributes: ['id', 'token_hash', 'user_agent', 'ip_address', 'created_at', 'expires_at'],
      order: [['created_at', 'DESC']]
    });

    const sessions = rows.map((row) => ({
      id: row.id,
      userAgent: row.user_agent,
      ipAddress: row.ip_address,
      createdAt: row.created_at,
      expiresAt: row.expires_at,
      isCurrent: Boolean(currentHash && row.token_hash === currentHash)
    }));

    return res.json({ sessions });
  } catch (error) {
    console.error('List Sessions Error:', error);
    return res.status(500).json({ error: 'Failed to load active sessions' });
  }
};

const revokeSession = async (req, res) => {
  try {
    const { id } = req.params;
    const session = await RefreshToken.findOne({
      where: { id, user_id: req.user.User_id, revoked_at: null }
    });
    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }

    await RefreshToken.update(
      { revoked_at: new Date() },
      { where: { family_id: session.family_id, user_id: req.user.User_id, revoked_at: null } }
    );

    const currentHash = req.cookies?.[REFRESH_COOKIE_NAME] ? sha256(req.cookies[REFRESH_COOKIE_NAME]) : null;
    const revokedCurrent = Boolean(currentHash && session.token_hash === currentHash);
    if (revokedCurrent) {
      clearRefreshCookie(res);
    }

    return res.json({ message: 'Session revoked', revokedCurrent });
  } catch (error) {
    console.error('Revoke Session Error:', error);
    return res.status(500).json({ error: 'Failed to revoke session' });
  }
};

const getMe = async (req, res) => {
  return res.json({ user: formatUserPayload(req.user) });
};

const changePassword = async (req, res) => {
  try {
    const { Current_Password, New_Password } = req.validatedBody;
    if (Current_Password === New_Password) {
      return res.status(400).json({ error: 'New password must differ from your current password' });
    }

    const user = await User.findByPk(req.user.User_id, {
      include: [
        { model: Role, attributes: ['Role_name'] },
        { model: Admin, required: false }
      ]
    });
    if (!user) return res.status(404).json({ error: 'Account not found' });

    const isMatch = await bcrypt.compare(Current_Password, user.Password);
    if (!isMatch) {
      return res.status(400).json({ error: 'Current password is incorrect' });
    }

    const hashed = await bcrypt.hash(New_Password, 12);
    const issued = await sequelize.transaction(async (t) => {
      user.Password = hashed;
      user.token_version = (user.token_version || 0) + 1;
      await user.save({ transaction: t });
      await revokeAllUserSessions(user.User_id, t);
      return issueRefreshSession({ user, req, res, transaction: t });
    });

    return res.json({
      message: 'Password updated and all other devices were signed out.',
      accessToken: issued.accessToken,
      csrfToken: issued.csrfToken,
      user: formatUserPayload(user)
    });
  } catch (error) {
    console.error('Change Password Error:', error);
    return res.status(500).json({ error: 'Failed to update password' });
  }
};

const forgotPassword = async (req, res) => {
  const genericMsg = 'If an account exists for that email, a 6-digit password reset code has been sent.';
  try {
    const { Email } = req.validatedBody;
    const user = await User.findOne({ where: { Email } });
    if (!user || user.Status === 'Suspended') {
      return res.json({ message: genericMsg });
    }

    const latest = await PasswordReset.findOne({
      where: { User_id: user.User_id },
      order: [['Created_at', 'DESC']]
    });
    if (latest && Date.now() - new Date(latest.Created_at).getTime() < RESEND_COOLDOWN_MS) {
      return res.json({ message: genericMsg });
    }

    await PasswordReset.update(
      { invalidated_at: new Date() },
      { where: { User_id: user.User_id, Is_used: false, invalidated_at: null } }
    );

    const otp = generateSixDigitOtp();
    await PasswordReset.create({
      User_id: user.User_id,
      OTP_Token: null,
      otp_hash: hmacOtp('reset-password', user.User_id, otp),
      attempts: 0,
      Expiry_time: new Date(Date.now() + OTP_TTL_MS),
      Is_used: false
    });

    const mailResult = await sendPasswordResetOtpEmail({ to: user.Email, name: user.Name, otp });
    if (!mailResult.delivered) {
      return res.status(503).json({ error: 'Unable to send reset email right now. Please try again later.' });
    }

    return res.json({ message: genericMsg });
  } catch (error) {
    console.error('Forgot Password Error:', error);
    return res.status(500).json({ error: 'Failed to initiate password reset' });
  }
};

const resetPassword = async (req, res) => {
  try {
    const { Email, OTP_Token, New_Password } = req.validatedBody;
    const user = await User.findOne({ where: { Email } });
    if (!user) {
      return res.status(400).json({ error: 'Invalid email or reset code' });
    }

    const resetRecord = await PasswordReset.findOne({
      where: { User_id: user.User_id, Is_used: false, invalidated_at: null },
      order: [['Created_at', 'DESC']]
    });

    if (!resetRecord || !resetRecord.otp_hash) {
      return res.status(400).json({ error: 'No active reset code found. Request a new code.' });
    }
    if (new Date() > new Date(resetRecord.Expiry_time)) {
      resetRecord.invalidated_at = new Date();
      await resetRecord.save();
      return res.status(400).json({ error: 'Reset code expired. Request a new code.' });
    }
    if (resetRecord.attempts >= MAX_OTP_ATTEMPTS) {
      resetRecord.invalidated_at = new Date();
      await resetRecord.save();
      return res.status(429).json({ error: 'Too many invalid attempts. Request a new reset code.' });
    }

    const expectedHash = hmacOtp('reset-password', user.User_id, OTP_Token);
    if (!timingSafeHexEqual(expectedHash, resetRecord.otp_hash)) {
      resetRecord.attempts += 1;
      if (resetRecord.attempts >= MAX_OTP_ATTEMPTS) {
        resetRecord.invalidated_at = new Date();
      }
      await resetRecord.save();
      const remaining = Math.max(0, MAX_OTP_ATTEMPTS - resetRecord.attempts);
      return res.status(400).json({
        error: remaining > 0
          ? `Invalid reset code. ${remaining} attempt(s) remaining.`
          : 'Too many invalid attempts. Please request a new reset code.'
      });
    }

    const hashedPassword = await bcrypt.hash(New_Password, 12);
    await sequelize.transaction(async (t) => {
      user.Password = hashedPassword;
      user.token_version = (user.token_version || 0) + 1;
      user.failed_login_attempts = 0;
      user.locked_until = null;
      await user.save({ transaction: t });

      resetRecord.Is_used = true;
      await resetRecord.save({ transaction: t });

      await revokeAllUserSessions(user.User_id, t);
    });

    clearRefreshCookie(res);
    return res.json({ message: 'Password updated successfully. All prior sessions were signed out.' });
  } catch (error) {
    console.error('Reset Password Error:', error);
    return res.status(500).json({ error: 'Failed to reset password' });
  }
};

module.exports = {
  formatUserPayload,
  purgeExpiredPendingRegistrations,
  register,
  cancelRegistration,
  verifyEmail,
  resendVerification,
  login,
  refresh,
  logout,
  logoutAll,
  listSessions,
  revokeSession,
  getMe,
  changePassword,
  forgotPassword,
  resetPassword
};
