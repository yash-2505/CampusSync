require('dotenv').config();

function requireSecret(name, minLength = 32) {
  const value = (process.env[name] || '').trim();
  if (!value || value.length < minLength) {
    throw new Error(
      `Missing or weak required environment variable "${name}" (minimum ${minLength} characters).\n` +
      `Copy backend/.env.example to backend/.env and generate a secret with:\n` +
      `  node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`
    );
  }
  if (/^(replace_with|dev_|changeme|secret)/i.test(value)) {
    throw new Error(`Environment variable "${name}" still uses a placeholder value. Replace it with a strong random secret.`);
  }
  return value;
}

const NODE_ENV = process.env.NODE_ENV || 'development';
const IS_PROD = NODE_ENV === 'production';

const rawCors = process.env.CORS_ORIGIN || 'http://localhost:5173';
const CORS_ORIGINS = rawCors
  .split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean);

const rawDomains = process.env.ALLOWED_CAMPUS_DOMAINS || '';
const ALLOWED_CAMPUS_DOMAINS = rawDomains
  .split(',')
  .map((d) => d.trim().toLowerCase().replace(/^@/, ''))
  .filter(Boolean);

const COOKIE_SAME_SITE = String(process.env.COOKIE_SAME_SITE || 'lax').trim().toLowerCase();
const COOKIE_SECURE = process.env.COOKIE_SECURE ? process.env.COOKIE_SECURE === 'true' : IS_PROD;

if (!['lax', 'strict', 'none'].includes(COOKIE_SAME_SITE)) {
  throw new Error('COOKIE_SAME_SITE must be one of: lax, strict, none.');
}
if (COOKIE_SAME_SITE === 'none' && !COOKIE_SECURE) {
  throw new Error('COOKIE_SAME_SITE=none requires COOKIE_SECURE=true for cross-origin cookie delivery.');
}

const env = {
  NODE_ENV,
  IS_PROD,
  PORT: Number(process.env.PORT || 5000),
  JWT_SECRET: requireSecret('JWT_SECRET', 32),
  JWT_REFRESH_SECRET: requireSecret('JWT_REFRESH_SECRET', 32),
  OTP_HMAC_SECRET: requireSecret('OTP_HMAC_SECRET', 32),
  TICKET_SIGNING_SECRET: (process.env.TICKET_SIGNING_SECRET || '').trim().length >= 32
    ? process.env.TICKET_SIGNING_SECRET.trim()
    : requireSecret('OTP_HMAC_SECRET', 32),
  ACCESS_TOKEN_TTL: process.env.ACCESS_TOKEN_TTL || '15m',
  REFRESH_TOKEN_TTL_DAYS: Math.max(1, Number(process.env.REFRESH_TOKEN_TTL_DAYS || 7)),
  COOKIE_SECURE,
  COOKIE_SAME_SITE,
  CORS_ORIGINS,
  FRONTEND_URL: (process.env.FRONTEND_URL || CORS_ORIGINS[0] || 'http://localhost:5173').replace(/\/+$/, ''),
  ALLOWED_CAMPUS_DOMAINS,
  SMTP_HOST: (process.env.SMTP_HOST || '').trim(),
  SMTP_PORT: Number(process.env.SMTP_PORT || 465),
  SMTP_SECURE: process.env.SMTP_SECURE ? process.env.SMTP_SECURE === 'true' : Number(process.env.SMTP_PORT || 465) === 465,
  SMTP_USER: (process.env.SMTP_USER || '').trim(),
  SMTP_PASS: (process.env.SMTP_PASS || '').replace(/\s+/g, ''),
  SMTP_FROM: (process.env.SMTP_FROM || '').trim(),
  // Pillar 2 — Payments (Razorpay Test Mode + Direct UPI QR/UTR)
  RAZORPAY_KEY_ID: (process.env.RAZORPAY_KEY_ID || '').trim(),
  RAZORPAY_KEY_SECRET: (process.env.RAZORPAY_KEY_SECRET || '').trim(),
  RAZORPAY_WEBHOOK_SECRET: (process.env.RAZORPAY_WEBHOOK_SECRET || '').trim(),
  DEFAULT_UPI_VPA: (process.env.DEFAULT_UPI_VPA || '').trim(),
  DEFAULT_UPI_PAYEE_NAME: (process.env.DEFAULT_UPI_PAYEE_NAME || 'CampusSync Events').trim(),
  SEAT_HOLD_MINUTES: Math.min(30, Math.max(5, Number(process.env.SEAT_HOLD_MINUTES || 10)))
};

if (IS_PROD && CORS_ORIGINS.includes('*')) {
  throw new Error('CORS_ORIGIN cannot contain wildcard "*" in production.');
}

if (IS_PROD && env.RAZORPAY_KEY_ID && !env.RAZORPAY_KEY_ID.startsWith('rzp_test_')) {
  console.warn('[CONFIG] Live Razorpay key detected — ensure institutional KYC and gateway fee approval are complete.');
}

module.exports = env;
