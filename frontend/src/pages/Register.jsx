import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import {
  User,
  Mail,
  Lock,
  Phone,
  ArrowRight,
  BadgeInfo,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Trash2
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { normalizeIndianPhoneInput, evaluatePasswordStrength } from '../lib/validation';

const EMPTY_FORM = {
  Name: '',
  Email: '',
  College_id: '',
  Phone: '',
  Role_name: 'Student',
  Password: '',
  ConfirmPassword: ''
};

const Register = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const regParams = new URLSearchParams(location.search);
  const initialRole = ['Student', 'Club Organizer', 'Faculty/Staff', 'Visitor'].includes(regParams.get('role'))
    ? regParams.get('role')
    : 'Student';
  const rawRedirect = regParams.get('redirect') || location.state?.from || '';
  const safeRedirect = rawRedirect.startsWith('/') && !rawRedirect.startsWith('//') ? rawRedirect : '';
  const [step, setStep] = useState('form'); // 'form' | 'verify'
  const [formData, setFormData] = useState({ ...EMPTY_FORM, Role_name: initialRole });
  const [pendingToken, setPendingToken] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [otp, setOtp] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [cancelNotice, setCancelNotice] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const isCampusMember = ['Student', 'Club Organizer', 'Faculty/Staff'].includes(formData.Role_name);
  const normalizedPhone = normalizeIndianPhoneInput(formData.Phone);
  const pwdCheck = evaluatePasswordStrength(formData.Password);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setTimeout(() => setResendCooldown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendCooldown]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const discardPendingDraft = async () => {
    if (!pendingToken) return;
    const tokenToCancel = pendingToken;
    setPendingToken('');
    try {
      await apiFetch('/api/auth/cancel-registration', {
        method: 'POST',
        body: JSON.stringify({ pendingToken: tokenToCancel })
      });
    } catch {
      // Unverified drafts auto-expire in 15 minutes even if offline
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setCancelNotice('');

    if (!normalizedPhone) {
      setError('Enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.');
      return;
    }
    if (isCampusMember && !formData.College_id.trim()) {
      setError('College / Enrollment ID is required for campus member accounts.');
      return;
    }
    if (!pwdCheck.valid) {
      setError('Password must be at least 10 characters with uppercase, lowercase, and a number.');
      return;
    }
    if (formData.Password !== formData.ConfirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      const res = await apiFetch('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          Name: formData.Name.trim(),
          Email: formData.Email.trim(),
          College_id: isCampusMember ? formData.College_id.trim() : '',
          Phone: normalizedPhone,
          Role_name: formData.Role_name,
          Password: formData.Password
        })
      });
      const data = await res.json();
      if (res.ok && data.requiresVerification) {
        setPendingToken(data.pendingToken || '');
        setOtp('');
        setStatusMessage(data.message || 'Verification code sent to your email.');
        setResendCooldown(60);
        setStep('verify');
      } else if (data.code === 'EMAIL_NOT_VERIFIED') {
        setStatusMessage('This email has an existing unverified account. Enter your code or request a new one.');
        setStep('verify');
      } else {
        setError(data.error || 'Registration failed');
      }
    } catch {
      setError('Network connection error. Please check that the backend server is running.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch('/api/auth/verify-email', {
        method: 'POST',
        body: JSON.stringify({
          Email: formData.Email.trim(),
          OTP_Token: otp.trim()
        })
      });
      const data = await res.json();
      if (res.ok) {
        setPendingToken('');
        navigate(safeRedirect ? `/login?redirect=${encodeURIComponent(safeRedirect)}` : '/login', {
          state: {
            email: formData.Email.trim(),
            infoMessage: data.message,
            from: safeRedirect || undefined
          }
        });
      } else {
        setError(data.error || 'Invalid verification code');
      }
    } catch {
      setError('Network error verifying email');
    } finally {
      setLoading(false);
    }
  };

  const handleEditDetails = async () => {
    setError('');
    setStatusMessage('');
    setOtp('');
    await discardPendingDraft();
    setStep('form');
  };

  const handleCancelRegistration = async () => {
    setLoading(true);
    setError('');
    setStatusMessage('');
    try {
      await discardPendingDraft();
      setFormData(EMPTY_FORM);
      setOtp('');
      setResendCooldown(0);
      setStep('form');
      setCancelNotice('Registration cancelled. No details were saved.');
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (resendCooldown > 0) return;
    setError('');
    try {
      const res = await apiFetch('/api/auth/resend-verification', {
        method: 'POST',
        body: JSON.stringify({ Email: formData.Email.trim() })
      });
      const data = await res.json();
      if (res.ok) {
        setStatusMessage(data.message);
        setResendCooldown(60);
      } else {
        setError(data.error || 'Could not resend code');
      }
    } catch {
      setError('Network error resending code');
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 sm:p-6 lg:p-8">
      <div className="max-w-lg w-full bg-white p-8 sm:p-10 rounded-2xl border border-brand-gray-light shadow-card-hover">

        <div className="text-center mb-6">
          <div className="w-12 h-12 rounded-full bg-brand-yellow flex items-center justify-center font-condensed font-bold text-brand-black text-xl leading-none mx-auto mb-3">
            CS
          </div>
          <h2 className="heading-display text-3xl text-brand-black">
            {step === 'form' ? 'CREATE ACCOUNT' : 'VERIFY EMAIL'}
          </h2>
          <p className="text-brand-gray text-xs mt-1">
            {step === 'form'
              ? 'Register with a verified email and valid Indian mobile number.'
              : `Enter the 6-digit code sent to ${formData.Email.trim()}`}
          </p>
        </div>

        {cancelNotice && (
          <div className="mb-4 p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold">
            {cancelNotice}
          </div>
        )}

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
            {error}
          </div>
        )}

        {step === 'verify' ? (
          <form onSubmit={handleVerifyOtp} className="space-y-4">
            {statusMessage && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium flex items-start gap-2">
                <CheckCircle2 size={15} className="shrink-0 mt-0.5" />
                <span>{statusMessage}</span>
              </div>
            )}

            <div>
              <label className="label-dbtm">6-Digit Email OTP</label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                required
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="000000"
                className="input-dbtm font-mono text-center text-xl tracking-[0.45em]"
              />
              <p className="mt-1.5 text-[10px] text-brand-gray font-medium text-center">
                Didn&apos;t see the email? Check your Spam or Junk folder.
              </p>
            </div>

            <button type="submit" disabled={loading || otp.length !== 6} className="btn-pill-yellow w-full justify-center cursor-pointer disabled:opacity-50">
              {loading ? 'VERIFYING...' : 'VERIFY & CREATE ACCOUNT'} <ArrowRight size={14} />
            </button>

            <button
              type="button"
              disabled={loading}
              onClick={handleCancelRegistration}
              className="btn-pill-outline w-full justify-center text-red-600 border-red-200 hover:bg-red-50 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Trash2 size={13} /> CANCEL REGISTRATION
            </button>

            <div className="flex items-center justify-between text-xs pt-1">
              <button
                type="button"
                onClick={handleEditDetails}
                className="font-semibold text-brand-gray hover:text-brand-black cursor-pointer"
              >
                ← Edit details
              </button>
              <button
                type="button"
                disabled={resendCooldown > 0}
                onClick={handleResend}
                className="font-bold text-brand-black hover:text-amber-600 disabled:text-brand-gray cursor-pointer"
              >
                {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend code'}
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div>
              <label className="label-dbtm">Full Name</label>
              <div className="relative">
                <User className="absolute left-3.5 top-1/2 -translate-y-1/2 text-brand-gray" size={15} />
                <input
                  type="text"
                  name="Name"
                  required
                  value={formData.Name}
                  onChange={handleChange}
                  placeholder="Enter your full name"
                  className="input-dbtm pl-10"
                />
              </div>
            </div>

            <div>
              <label className="label-dbtm">Email Address</label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 text-brand-gray" size={15} />
                <input
                  type="email"
                  name="Email"
                  required
                  autoComplete="email"
                  value={formData.Email}
                  onChange={handleChange}
                  placeholder="you@gmail.com"
                  className="input-dbtm pl-10"
                />
              </div>
              <p className="mt-1 text-[10px] text-brand-gray font-medium">
                Accepts Gmail, Yahoo, Outlook, iCloud, Proton, Zoho, and university emails (no temporary/disposable addresses).
              </p>
            </div>

            <div>
              <label className="label-dbtm">Indian Mobile Number</label>
              <div className="flex items-center gap-2">
                <span className="px-3 py-2.5 rounded-xl bg-brand-off-white border border-brand-gray-light text-xs font-bold text-brand-black shrink-0">
                  +91
                </span>
                <div className="relative flex-1">
                  <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 text-brand-gray" size={14} />
                  <input
                    type="tel"
                    name="Phone"
                    inputMode="numeric"
                    required
                    value={formData.Phone}
                    onChange={handleChange}
                    placeholder="9876543210"
                    className="input-dbtm pl-10"
                  />
                </div>
              </div>
              <p className={`mt-1 text-[10px] font-medium ${formData.Phone ? (normalizedPhone ? 'text-emerald-700' : 'text-red-600') : 'text-brand-gray'}`}>
                {formData.Phone
                  ? normalizedPhone
                    ? `Valid Indian mobile: ${normalizedPhone}`
                    : 'Must be 10 digits starting with 6, 7, 8, or 9'
                  : 'Required — 10-digit Indian mobile starting with 6, 7, 8, or 9'}
              </p>
            </div>

            <div>
              <label className="label-dbtm">Campus Role</label>
              <select name="Role_name" value={formData.Role_name} onChange={handleChange} className="input-dbtm">
                <option value="Student">Student (Requires Faculty/Staff Approval)</option>
                <option value="Club Organizer">Club Organizer (Requires Admin Approval)</option>
                <option value="Faculty/Staff">Faculty / Staff (Requires Admin Approval)</option>
                <option value="Visitor">Visitor (Instant Access After Email Verification)</option>
              </select>
              {formData.Role_name === 'Visitor' && (
                <p className="mt-1 text-[10px] text-emerald-700 font-medium">
                  Visitor accounts activate immediately after email OTP verification — explore the live campus map, book Visitor event passes, and verify tickets.
                </p>
              )}
            </div>

            {isCampusMember && (
              <div>
                <label className="label-dbtm">College / Enrollment ID</label>
                <div className="relative">
                  <BadgeInfo className="absolute left-3.5 top-1/2 -translate-y-1/2 text-brand-gray" size={15} />
                  <input
                    type="text"
                    name="College_id"
                    required
                    value={formData.College_id}
                    onChange={handleChange}
                    placeholder="e.g. AU2240123"
                    className="input-dbtm pl-10 uppercase"
                  />
                </div>
              </div>
            )}

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="label-dbtm">Password</label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 text-brand-gray" size={14} />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    name="Password"
                    required
                    autoComplete="new-password"
                    value={formData.Password}
                    onChange={handleChange}
                    placeholder="Min. 10 characters"
                    className="input-dbtm pl-9 pr-9"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-brand-gray hover:text-brand-black cursor-pointer"
                  >
                    {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                </div>
              </div>

              <div>
                <label className="label-dbtm">Confirm Password</label>
                <input
                  type={showPassword ? 'text' : 'password'}
                  name="ConfirmPassword"
                  required
                  autoComplete="new-password"
                  value={formData.ConfirmPassword}
                  onChange={handleChange}
                  placeholder="Re-enter password"
                  className="input-dbtm"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1 text-[10px] pt-0.5">
              {[
                ['length', '10+ characters'],
                ['upper', 'Uppercase (A–Z)'],
                ['lower', 'Lowercase (a–z)'],
                ['digit', 'Number (0–9)']
              ].map(([key, label]) => (
                <span
                  key={key}
                  className={`inline-flex items-center gap-1 ${pwdCheck.checks[key] ? 'text-emerald-700 font-semibold' : 'text-brand-gray'}`}
                >
                  <Check size={11} /> {label}
                </span>
              ))}
            </div>

            <button type="submit" disabled={loading} className="btn-pill-yellow w-full justify-center cursor-pointer mt-2">
              {loading ? 'SENDING CODE...' : 'SEND VERIFICATION CODE'} <ArrowRight size={14} />
            </button>
          </form>
        )}

        <p className="mt-6 text-center text-xs text-brand-gray">
          Already registered?{' '}
          <Link
            to={safeRedirect ? `/login?redirect=${encodeURIComponent(safeRedirect)}` : '/login'}
            className="font-bold text-brand-black hover:text-amber-600 transition-colors"
          >
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
};

export default Register;
