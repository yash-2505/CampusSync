const nodemailer = require('nodemailer');
const env = require('../config/env');

let cachedTransporter = null;

function isSmtpConfigured() {
  return Boolean(
    env.SMTP_HOST &&
    env.SMTP_USER &&
    env.SMTP_PASS &&
    !env.SMTP_USER.includes('your-project-account') &&
    !env.SMTP_PASS.includes('xxxx')
  );
}

function getTransporter() {
  if (!isSmtpConfigured()) return null;
  if (!cachedTransporter) {
    cachedTransporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_SECURE,
      auth: {
        user: env.SMTP_USER,
        pass: env.SMTP_PASS
      }
    });
  }
  return cachedTransporter;
}

function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderEmailLayout({ title, greeting, bodyLines, otp, footerNote }) {
  const safeTitle = escapeHtml(title);
  const safeGreeting = escapeHtml(greeting);
  const safeBody = bodyLines.map((line) => `<p style="margin:0 0 12px;color:#334155;font-size:14px;line-height:1.6;">${escapeHtml(line)}</p>`).join('');
  const otpBlock = otp
    ? `<div style="margin:20px 0;padding:18px;border-radius:12px;background:#0A0A0A;text-align:center;">
         <div style="font-size:11px;letter-spacing:2px;color:#F4D000;font-weight:700;text-transform:uppercase;margin-bottom:6px;">One-Time Verification Code</div>
         <div style="font-family:'Courier New',monospace;font-size:32px;font-weight:800;letter-spacing:8px;color:#FFFFFF;">${escapeHtml(otp)}</div>
       </div>`
    : '';

  return `<!doctype html>
<html>
  <body style="margin:0;padding:24px;background:#f8fafc;font-family:Arial,Helvetica,sans-serif;">
    <div style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;">
      <div style="background:#0A0A0A;padding:20px 24px;">
        <span style="display:inline-block;width:30px;height:30px;border-radius:9999px;background:#F4D000;color:#0A0A0A;font-weight:800;text-align:center;line-height:30px;font-size:13px;margin-right:8px;">CS</span>
        <span style="color:#ffffff;font-weight:700;font-size:18px;vertical-align:middle;">CampusSync</span>
      </div>
      <div style="padding:24px;">
        <h2 style="margin:0 0 12px;color:#0A0A0A;font-size:20px;">${safeTitle}</h2>
        <p style="margin:0 0 12px;color:#0f172a;font-size:14px;"><strong>${safeGreeting}</strong></p>
        ${safeBody}
        ${otpBlock}
        <p style="margin:18px 0 0;color:#64748b;font-size:12px;line-height:1.5;">${escapeHtml(footerNote || 'If you did not request this email, you can safely ignore it.')}</p>
      </div>
    </div>
  </body>
</html>`;
}

async function sendMail({ to, subject, text, html, devFallbackLog }) {
  const transporter = getTransporter();
  if (!transporter) {
    if (env.IS_PROD) {
      return { delivered: false, mode: 'unconfigured' };
    }
    if (devFallbackLog) {
      console.warn(`[MAILER] To: ${to} | Subject: ${subject} | ${devFallbackLog}`);
    }
    return { delivered: true, mode: 'dev_log' };
  }

  try {
    await transporter.sendMail({
      from: env.SMTP_FROM || `CampusSync <${env.SMTP_USER}>`,
      to,
      subject,
      text,
      html
    });
    return { delivered: true, mode: 'smtp' };
  } catch (err) {
    console.error('[MAILER ERROR] Failed to deliver email via SMTP:', err.message);
    return { delivered: false, mode: 'failed' };
  }
}

async function sendVerificationOtpEmail({ to, name, otp }) {
  return sendMail({
    to,
    subject: 'Verify your CampusSync email address',
    text: `Hi ${name},\n\nYour CampusSync email verification code is ${otp}. It expires in 15 minutes.\n\nNever share this code with anyone.`,
    html: renderEmailLayout({
      title: 'Verify Your Email',
      greeting: `Hi ${name},`,
      bodyLines: [
        'Enter the 6-digit code below inside CampusSync to verify your email address.',
        'This code expires in 15 minutes and can only be used once.'
      ],
      otp,
      footerNote: 'Never share this verification code with anyone. CampusSync staff will never ask for your password or OTP.'
    }),
    devFallbackLog: `Verification OTP: ${otp}`
  });
}

async function sendPasswordResetOtpEmail({ to, name, otp }) {
  return sendMail({
    to,
    subject: 'CampusSync password reset code',
    text: `Hi ${name},\n\nYour CampusSync password reset code is ${otp}. It expires in 15 minutes.\n\nIf you did not request a password reset, ignore this email.`,
    html: renderEmailLayout({
      title: 'Reset Your Password',
      greeting: `Hi ${name},`,
      bodyLines: [
        'We received a request to reset your CampusSync password.',
        'Enter the 6-digit code below to set a new password. This code expires in 15 minutes.'
      ],
      otp,
      footerNote: 'If you did not request this reset, no action is needed — your password remains unchanged.'
    }),
    devFallbackLog: `Password Reset OTP: ${otp}`
  });
}

async function sendAccountStatusEmail({ to, name, role, status, reason }) {
  const headline =
    status === 'Active'
      ? 'Your CampusSync Account is Approved'
      : status === 'Rejected'
        ? 'CampusSync Registration Update'
        : 'CampusSync Account Suspended';

  const bodyLines =
    status === 'Active'
      ? [`Your ${role} account has been approved. You can now sign in at ${env.FRONTEND_URL}/login.`]
      : status === 'Rejected'
        ? [
            `Your ${role} registration request could not be approved at this time.`,
            reason ? `Reason: ${reason}` : 'Please contact the campus administrator if you believe this was an error.'
          ]
        : [
            `Your ${role} account has been suspended and all active sessions have been signed out.`,
            reason ? `Reason: ${reason}` : 'Please contact the campus administrator for assistance.'
          ];

  return sendMail({
    to,
    subject: headline,
    text: `Hi ${name},\n\n${bodyLines.join('\n')}`,
    html: renderEmailLayout({
      title: headline,
      greeting: `Hi ${name},`,
      bodyLines,
      footerNote: 'This is an automated security notification from CampusSync.'
    })
  });
}

async function sendTicketConfirmationEmail({ to, name, eventTitle, venue, startDatetime, ticketCode, status, amountPaise }) {
  const when = startDatetime
    ? new Date(startDatetime).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
    : 'TBA';
  const paidLine = amountPaise > 0 ? `Amount Paid: INR ${(amountPaise / 100).toFixed(2)}` : 'Admission: Free Pass';
  const title = status === 'Waitlisted' ? 'You Are on the Waitlist' : 'Your CampusSync Pass Is Confirmed';

  return sendMail({
    to,
    subject: `${title} — ${eventTitle}`,
    text: `Hi ${name},\n\nEvent: ${eventTitle}\nVenue: ${venue}\nDate: ${when}\nTicket Code: ${ticketCode}\nStatus: ${status}\n${paidLine}\n\nOpen ${env.FRONTEND_URL}/events?tab=my-passes to view your QR pass.`,
    html: renderEmailLayout({
      title,
      greeting: `Hi ${name},`,
      bodyLines: [
        `Event: ${eventTitle}`,
        `Venue: ${venue}`,
        `Date: ${when}`,
        `Ticket Code: ${ticketCode} (${status})`,
        paidLine,
        `Open ${env.FRONTEND_URL}/events?tab=my-passes to view your signed QR admission pass.`
      ],
      footerNote: 'Present your QR pass at the venue entrance desk for check-in.'
    })
  });
}

async function sendPaymentRejectedEmail({ to, name, eventTitle, ref, reason }) {
  return sendMail({
    to,
    subject: `Payment Verification Update — ${eventTitle}`,
    text: `Hi ${name},\n\nYour UPI payment reference (${ref}) for "${eventTitle}" could not be verified.\n${reason ? `Reason: ${reason}\n` : ''}Your held seat has been released. If you believe this is a mistake, contact the event organizer.`,
    html: renderEmailLayout({
      title: 'Payment Not Verified',
      greeting: `Hi ${name},`,
      bodyLines: [
        `Your payment submission (${ref}) for "${eventTitle}" could not be verified.`,
        reason ? `Reason: ${reason}` : 'Your seat hold has been released so other attendees can register.',
        'If money was debited from your bank account, contact the event organizer with your 12-digit UTR number.'
      ],
      footerNote: 'Automated payment status notification from CampusSync.'
    })
  });
}

module.exports = {
  isSmtpConfigured,
  sendVerificationOtpEmail,
  sendPasswordResetOtpEmail,
  sendAccountStatusEmail,
  sendTicketConfirmationEmail,
  sendPaymentRejectedEmail
};
