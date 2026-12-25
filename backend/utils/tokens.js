const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const RefreshToken = require('../models/RefreshToken');

const REFRESH_COOKIE_NAME = 'cs_refresh';
const REFRESH_COOKIE_PATH = '/api/auth';

function sha256(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

function hmacOtp(purpose, userId, otp) {
  return crypto
    .createHmac('sha256', env.OTP_HMAC_SECRET)
    .update(`${purpose}:${userId}:${String(otp).trim()}`)
    .digest('hex');
}

function timingSafeHexEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
  } catch {
    return false;
  }
}

function generateSixDigitOtp() {
  return String(crypto.randomInt(100000, 1000000));
}

function signAccessToken(user) {
  return jwt.sign(
    {
      sub: user.User_id,
      role: user.Role?.Role_name || 'Student',
      tv: user.token_version ?? 0,
      jti: crypto.randomUUID()
    },
    env.JWT_SECRET,
    {
      expiresIn: env.ACCESS_TOKEN_TTL,
      issuer: 'campussync-api',
      audience: 'campussync-web'
    }
  );
}

function verifyAccessToken(token) {
  return jwt.verify(token, env.JWT_SECRET, {
    issuer: 'campussync-api',
    audience: 'campussync-web'
  });
}

function getRefreshCookieOptions() {
  return {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: env.COOKIE_SAME_SITE,
    path: REFRESH_COOKIE_PATH,
    maxAge: env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000
  };
}

function clearRefreshCookie(res) {
  res.clearCookie(REFRESH_COOKIE_NAME, {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: env.COOKIE_SAME_SITE,
    path: REFRESH_COOKIE_PATH
  });
}

function getClientIp(req) {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim().slice(0, 64);
  }
  return String(req.ip || req.socket?.remoteAddress || 'unknown').slice(0, 64);
}

async function issueRefreshSession({ user, req, res, familyId = null, transaction = null }) {
  const rawRefresh = crypto.randomBytes(32).toString('hex');
  const rawCsrf = crypto.randomBytes(24).toString('hex');
  const resolvedFamily = familyId || crypto.randomUUID();
  const expiresAt = new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000);

  const record = await RefreshToken.create(
    {
      user_id: user.User_id,
      token_hash: sha256(rawRefresh),
      family_id: resolvedFamily,
      csrf_hash: sha256(rawCsrf),
      user_agent: String(req.headers['user-agent'] || 'Unknown browser').slice(0, 255),
      ip_address: getClientIp(req),
      expires_at: expiresAt
    },
    transaction ? { transaction } : undefined
  );

  res.cookie(REFRESH_COOKIE_NAME, rawRefresh, getRefreshCookieOptions());

  return {
    record,
    accessToken: signAccessToken(user),
    csrfToken: rawCsrf
  };
}

async function revokeAllUserSessions(userId, transaction = null) {
  await RefreshToken.update(
    { revoked_at: new Date() },
    {
      where: { user_id: userId, revoked_at: null },
      ...(transaction ? { transaction } : {})
    }
  );
}

module.exports = {
  REFRESH_COOKIE_NAME,
  sha256,
  hmacOtp,
  timingSafeHexEqual,
  generateSixDigitOtp,
  signAccessToken,
  verifyAccessToken,
  clearRefreshCookie,
  issueRefreshSession,
  revokeAllUserSessions
};
