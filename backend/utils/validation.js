const { z } = require('zod');
const disposableDomains = require('disposable-email-domains');

const DISPOSABLE_EMAIL_DOMAINS = new Set(disposableDomains);

/**
 * Checks whether an email address belongs to a known disposable/temporary domain,
 * including subdomains (e.g. foo.mailinator.com).
 */
function isDisposableEmail(email) {
  if (typeof email !== 'string') return false;
  const parts = email.trim().toLowerCase().split('@');
  if (parts.length !== 2) return false;
  const labels = parts[1].split('.').filter(Boolean);
  for (let i = 0; i <= labels.length - 2; i += 1) {
    const candidate = labels.slice(i).join('.');
    if (DISPOSABLE_EMAIL_DOMAINS.has(candidate)) return true;
  }
  return false;
}

const COMMON_WEAK_PASSWORDS = new Set([
  'password123',
  'password1234',
  'qwerty12345',
  'admin12345',
  'campussync123',
  '1234567890',
  'letmein123'
]);

/**
 * Normalize and validate an Indian mobile number.
 * Accepts optional +91, 91, or leading 0, spaces, hyphens, or parentheses.
 * Returns "+91XXXXXXXXXX" where X starts with 6, 7, 8, or 9; or null if invalid.
 */
function normalizeIndianPhone(raw) {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().replace(/[\s\-()]/g, '');
  const match = cleaned.match(/^(?:\+91|91|0)?([6-9]\d{9})$/);
  if (!match) return null;
  return `+91${match[1]}`;
}

function isValidIndianPhone(raw) {
  return normalizeIndianPhone(raw) !== null;
}

const indianPhoneSchema = z
  .string({ required_error: 'Indian mobile number is required' })
  .trim()
  .refine(isValidIndianPhone, {
    message: 'Enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9'
  })
  .transform((val) => normalizeIndianPhone(val));

const strongPasswordSchema = z
  .string({ required_error: 'Password is required' })
  .min(10, 'Password must be at least 10 characters long')
  .max(128, 'Password is too long')
  .refine((val) => /[a-z]/.test(val), 'Password must include a lowercase letter')
  .refine((val) => /[A-Z]/.test(val), 'Password must include an uppercase letter')
  .refine((val) => /\d/.test(val), 'Password must include a number')
  .refine(
    (val) => !COMMON_WEAK_PASSWORDS.has(val.toLowerCase()),
    'This password is too common; choose a stronger password'
  );

const emailSchema = z
  .string({ required_error: 'Email is required' })
  .trim()
  .toLowerCase()
  .email('Enter a valid email address')
  .max(100, 'Email is too long');

const PUBLIC_REGISTER_ROLES = ['Student', 'Club Organizer', 'Faculty/Staff', 'Visitor'];

const registerSchema = z
  .object({
    Name: z.string().trim().min(2, 'Full name must be at least 2 characters').max(100),
    Email: emailSchema.refine((val) => !isDisposableEmail(val), {
      message: 'Temporary or disposable email addresses are not allowed. Use Gmail, Yahoo, Outlook, iCloud, Zoho, or your university email.'
    }),
    Password: strongPasswordSchema,
    Role_name: z.enum(PUBLIC_REGISTER_ROLES, {
      errorMap: () => ({ message: 'Select a valid campus role' })
    }),
    Phone: indianPhoneSchema,
    College_id: z.string().trim().max(50).optional().or(z.literal(''))
  })
  .superRefine((data, ctx) => {
    const needsCollegeId = ['Student', 'Club Organizer', 'Faculty/Staff'].includes(data.Role_name);
    const id = (data.College_id || '').trim();
    if (needsCollegeId && !id) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['College_id'],
        message: 'College / Enrollment ID is required for campus member accounts'
      });
    } else if (id && !/^[A-Za-z0-9\-_/]{4,50}$/.test(id)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['College_id'],
        message: 'College ID may only contain letters, digits, hyphens, slashes, or underscores (4–50 chars)'
      });
    }
  });

const loginSchema = z.object({
  Email: emailSchema,
  Password: z.string({ required_error: 'Password is required' }).min(1, 'Password is required').max(128)
});

const otpSchema = z
  .string({ required_error: 'Verification code is required' })
  .trim()
  .regex(/^\d{6}$/, 'Enter the 6-digit numeric code');

const verifyEmailSchema = z.object({
  Email: emailSchema,
  OTP_Token: otpSchema
});

const resendVerificationSchema = z.object({
  Email: emailSchema
});

const cancelRegistrationSchema = z.object({
  pendingToken: z.string({ required_error: 'Registration token is required' }).trim().min(32).max(128)
});

const forgotPasswordSchema = z.object({
  Email: emailSchema
});

const resetPasswordSchema = z.object({
  Email: emailSchema,
  OTP_Token: otpSchema,
  New_Password: strongPasswordSchema
});

const changePasswordSchema = z.object({
  Current_Password: z.string().min(1, 'Current password is required').max(128),
  New_Password: strongPasswordSchema
});

const updateProfileSchema = z.object({
  Name: z.string().trim().min(2, 'Full name must be at least 2 characters').max(100),
  Phone: indianPhoneSchema
});

const updateUserStatusSchema = z.object({
  Status: z.enum(['Active', 'Suspended', 'Pending', 'Rejected']),
  rejection_reason: z.string().trim().max(255).optional().nullable()
});

const updateAdminPermissionsSchema = z.object({
  Department: z.string().trim().min(2).max(100).optional(),
  Designation: z.string().trim().min(2).max(100).optional(),
  can_approve_events: z.boolean().optional(),
  can_modify_facilities: z.boolean().optional()
});

const UPI_VPA_REGEX = /^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64}$/;

const bookEventSchema = z.object({
  Event_id: z.coerce.number().int().positive('Valid Event ID is required'),
  idempotencyKey: z.string().trim().min(8).max(64).optional()
});

const razorpayVerifySchema = z.object({
  order_id: z.string().uuid('Valid order ID is required'),
  razorpay_order_id: z.string().trim().min(4).max(100),
  razorpay_payment_id: z.string().trim().min(4).max(100),
  razorpay_signature: z.string().trim().min(16).max(200)
});

const submitUtrSchema = z.object({
  order_id: z.string().uuid('Valid order ID is required'),
  utr_reference: z.string().trim().regex(/^\d{12}$/, 'Enter the exact 12-digit UPI UTR / Reference number'),
  payer_vpa: z.string().trim().refine((v) => !v || UPI_VPA_REGEX.test(v), 'Invalid payer UPI ID format').optional().or(z.literal(''))
});

const rejectOrderSchema = z.object({
  rejection_reason: z.string().trim().min(3, 'Provide a brief rejection reason').max(255)
});

const reconcileCsvSchema = z.object({
  csvText: z.string().trim().min(5, 'Paste or upload bank statement CSV data').max(500000),
  autoApprove: z.boolean().optional().default(false)
});

const validate = (schema) => (req, res, next) => {
  const result = schema.safeParse(req.body);
  if (!result.success) {
    const fieldErrors = {};
    for (const issue of result.error.issues) {
      const key = issue.path.join('.') || 'form';
      if (!fieldErrors[key]) fieldErrors[key] = issue.message;
    }
    return res.status(400).json({
      error: result.error.issues[0]?.message || 'Invalid request data',
      fields: fieldErrors
    });
  }
  req.validatedBody = result.data;
  next();
};

module.exports = {
  PUBLIC_REGISTER_ROLES,
  normalizeIndianPhone,
  isValidIndianPhone,
  isDisposableEmail,
  strongPasswordSchema,
  registerSchema,
  loginSchema,
  verifyEmailSchema,
  resendVerificationSchema,
  cancelRegistrationSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  changePasswordSchema,
  updateProfileSchema,
  updateUserStatusSchema,
  updateAdminPermissionsSchema,
  UPI_VPA_REGEX,
  bookEventSchema,
  razorpayVerifySchema,
  submitUtrSchema,
  rejectOrderSchema,
  reconcileCsvSchema,
  validate
};
