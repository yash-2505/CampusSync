const crypto = require('crypto');
const QRCode = require('qrcode');
const env = require('../config/env');

function base64UrlEncode(str) {
  return Buffer.from(str, 'utf8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function base64UrlDecode(str) {
  const pad = str.length % 4 === 0 ? '' : '='.repeat(4 - (str.length % 4));
  const b64 = str.replace(/-/g, '+').replace(/_/g, '/') + pad;
  return Buffer.from(b64, 'base64').toString('utf8');
}

function generateTicketCode() {
  return `CS-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
}

function generateQrJti() {
  return crypto.randomBytes(16).toString('hex');
}

function generateMerchantTxnRef() {
  return `CSORD${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
}

function signQrToken({ jti, code, eventId }) {
  const payload = base64UrlEncode(JSON.stringify({ jti, code, eid: Number(eventId) }));
  const sig = crypto
    .createHmac('sha256', env.TICKET_SIGNING_SECRET)
    .update(`v1.${payload}`)
    .digest('hex');
  return `v1.${payload}.${sig}`;
}

function verifyQrToken(token) {
  if (typeof token !== 'string') return null;
  const trimmed = token.trim();
  const match = trimmed.match(/^(v1\.[A-Za-z0-9\-_]+)\.([a-f0-9]{64})$/);
  if (!match) return null;

  const signingInput = match[1];
  const providedSig = match[2];
  const expectedSig = crypto
    .createHmac('sha256', env.TICKET_SIGNING_SECRET)
    .update(signingInput)
    .digest('hex');

  try {
    if (!crypto.timingSafeEqual(Buffer.from(providedSig, 'hex'), Buffer.from(expectedSig, 'hex'))) {
      return null;
    }
    const payloadStr = base64UrlDecode(signingInput.slice(3));
    const parsed = JSON.parse(payloadStr);
    if (!parsed?.code || !parsed?.jti || !parsed?.eid) return null;
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Extracts either a signed v1 token or ticket code from a raw QR scan, URL, or manual input.
 */
function extractPassInput(input = '') {
  const trimmed = String(input).trim();
  if (!trimmed) return { token: null, code: null };

  // 1. Direct signed v1 token
  if (/^v1\.[A-Za-z0-9\-_]+\.[a-f0-9]{64}$/.test(trimmed)) {
    return { token: trimmed, code: null };
  }

  // 2. Verification URL (?token=v1... or ?code=...)
  const tokenParam = trimmed.match(/[?&]token=(v1\.[A-Za-z0-9\-_]+\.[a-f0-9]{64})/i);
  if (tokenParam) {
    return { token: tokenParam[1], code: null };
  }
  const codeParam = trimmed.match(/[?&]code=((?:CS-[A-F0-9]{12})|(?:TKT-[A-Za-z0-9-]+))/i);
  if (codeParam) {
    return { token: null, code: codeParam[1].toUpperCase() };
  }

  // 3. Direct opaque CS-... or legacy TKT-... code
  const csMatch = trimmed.match(/(CS-[A-F0-9]{12})/i);
  if (csMatch) return { token: null, code: csMatch[1].toUpperCase() };

  const legacyMatch = trimmed.match(/(TKT-\d+-\d+-\d+)/i);
  if (legacyMatch) return { token: null, code: legacyMatch[1].toUpperCase() };

  return { token: null, code: trimmed.toUpperCase() };
}

/**
 * Builds an HMAC-signed QR verification PNG data URL for a confirmed or waitlisted pass.
 */
async function buildSignedPassQr({ jti, code, eventId }) {
  const signedToken = signQrToken({ jti, code, eventId });
  const verifyUrl = `${env.FRONTEND_URL}/verify?token=${encodeURIComponent(signedToken)}`;
  const qrDataUrl = await QRCode.toDataURL(verifyUrl, {
    margin: 2,
    width: 320,
    errorCorrectionLevel: 'M'
  });
  return { signedToken, verifyUrl, qrDataUrl };
}

/**
 * Generates an NPCI-compliant UPI payment URI.
 * Per NPCI rules, `tr` and `mc` are attached ONLY for verified P2M merchant VPAs;
 * personal P2P VPAs omit `tr` so consumer apps (GPay/PhonePe) do not reject post-PIN.
 */
function buildUpiPaymentUri({ vpa, payeeName, amountPaise, merchantTxnRef, isMerchant, merchantCode }) {
  const amountRupees = (Number(amountPaise) / 100).toFixed(2);
  const params = new URLSearchParams({
    pa: vpa,
    pn: (payeeName || 'CampusSync Events').slice(0, 50),
    am: amountRupees,
    cu: 'INR',
    tn: `CampusSync ${merchantTxnRef}`
  });
  if (isMerchant && merchantTxnRef) {
    params.set('tr', merchantTxnRef);
    if (merchantCode) params.set('mc', merchantCode);
  }
  return `upi://pay?${params.toString()}`;
}

async function buildUpiQrDataUrl(upiUri) {
  return QRCode.toDataURL(upiUri, {
    margin: 2,
    width: 300,
    errorCorrectionLevel: 'M'
  });
}

function parseAllowedRoles(raw) {
  const fallback = ['Student', 'Faculty/Staff', 'Club Organizer', 'Visitor', 'Admin'];
  if (Array.isArray(raw)) return raw;
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : fallback;
  } catch {
    return fallback;
  }
}

module.exports = {
  generateTicketCode,
  generateQrJti,
  generateMerchantTxnRef,
  signQrToken,
  verifyQrToken,
  extractPassInput,
  buildSignedPassQr,
  buildUpiPaymentUri,
  buildUpiQrDataUrl,
  parseAllowedRoles
};
