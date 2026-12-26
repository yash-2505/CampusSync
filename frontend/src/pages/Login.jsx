import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import {
  Mail,
  Lock,
  ArrowRight,
  KeyRound,
  X,
  CheckCircle2,
  ShieldCheck,
  Eye,
  EyeOff,
  Check,
  Clock
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import { evaluatePasswordStrength } from '../lib/validation';

export const Login = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { login } = useAuth();
  const searchParams = new URLSearchParams(location.search);
  const rawRedirect = searchParams.get('redirect') || location.state?.from || '';
  const safeRedirect = rawRedirect.startsWith('/') && !rawRedirect.startsWith('//') ? rawRedirect : '';

  const [email, setEmail] = useState(() => location.state?.email || '');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [pendingMessage, setPendingMessage] = useState('');
  const [infoMessage, setInfoMessage] = useState(() => location.state?.infoMessage || '');

  // Email verification modal (triggered if user tries to sign in before verifying OTP)
  const [showVerifyModal, setShowVerifyModal] = useState(Boolean(location.state?.verifyEmail));
  const [verifyEmail, setVerifyEmail] = useState(() => location.state?.email || '');
  const [verifyOtp, setVerifyOtp] = useState('');
  const [verifyMessage, setVerifyMessage] = useState('');
  const [verifyError, setVerifyError] = useState('');
  const [verifyLoading, setVerifyLoading] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

  // Forgot / Reset password modal
  const [showResetModal, setShowResetModal] = useState(false);
  const [resetStep, setResetStep] = useState('request');
  const [resetEmail, setResetEmail] = useState('');
  const [resetOtp, setResetOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [resetMessage, setResetMessage] = useState('');
  const [resetError, setResetError] = useState('');
  const [resetLoading, setResetLoading] = useState(false);

  const resetPwdCheck = evaluatePasswordStrength(newPassword);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setTimeout(() => setResendCooldown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendCooldown]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setErrorMessage('');
    setPendingMessage('');
    setInfoMessage('');
    try {
      const res = await apiFetch('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ Email: email.trim(), Password: password })
      });
      const data = await res.json();
      if (res.ok && data.accessToken && data.user) {
        login(data.user, data.accessToken, data.csrfToken || null);
        if (safeRedirect) navigate(safeRedirect);
        else if (data.user.role === 'Admin') navigate('/admin');
        else if (data.user.role === 'Visitor') navigate('/map');
        else navigate('/');
      } else if (data.code === 'EMAIL_NOT_VERIFIED') {
        setVerifyEmail(data.email || email.trim());
        setVerifyMessage('');
        setVerifyError('');
        setVerifyOtp('');
        setShowVerifyModal(true);
        setErrorMessage(data.error || 'Please verify your email first.');
      } else if (data.code === 'ACCOUNT_PENDING') {
        setPendingMessage(data.error || 'Your account is pending approval.');
      } else {
        setErrorMessage(data.error || 'Invalid email or password');
      }
    } catch {
      setErrorMessage('Could not connect to the CampusSync server. Please check that the backend is running.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyEmail = async (e) => {
    e.preventDefault();
    setVerifyLoading(true);
    setVerifyError('');
    setVerifyMessage('');
    try {
      const res = await apiFetch('/api/auth/verify-email', {
        method: 'POST',
        body: JSON.stringify({ Email: verifyEmail.trim(), OTP_Token: verifyOtp.trim() })
      });
      const data = await res.json();
      if (res.ok) {
        setShowVerifyModal(false);
        setInfoMessage(data.message);
        setErrorMessage('');
        setEmail(verifyEmail.trim());
      } else {
        setVerifyError(data.error || 'Invalid verification code');
      }
    } catch {
      setVerifyError('Network error verifying email');
    } finally {
      setVerifyLoading(false);
    }
  };

  const handleResendVerify = async () => {
    if (resendCooldown > 0) return;
    setVerifyError('');
    setVerifyMessage('');
    try {
      const res = await apiFetch('/api/auth/resend-verification', {
        method: 'POST',
        body: JSON.stringify({ Email: verifyEmail.trim() })
      });
      const data = await res.json();
      if (res.ok) {
        setVerifyMessage(data.message);
        setResendCooldown(60);
      } else {
        setVerifyError(data.error || 'Could not resend code');
      }
    } catch {
      setVerifyError('Network error requesting code');
    }
  };

  const handleRequestOtp = async (e) => {
    e.preventDefault();
    setResetLoading(true);
    setResetError('');
    setResetMessage('');
    try {
      const res = await apiFetch('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ Email: resetEmail.trim() })
      });
      const data = await res.json();
      if (res.ok) {
        setResetStep('verify');
        setResetMessage(data.message);
      } else {
        setResetError(data.error || 'Could not request reset code');
      }
    } catch {
      setResetError('Network error requesting reset code');
    } finally {
      setResetLoading(false);
    }
  };

  const handleVerifyReset = async (e) => {
    e.preventDefault();
    setResetLoading(true);
    setResetError('');
    try {
      const res = await apiFetch('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({
          Email: resetEmail.trim(),
          OTP_Token: resetOtp.trim(),
          New_Password: newPassword
        })
      });
      const data = await res.json();
      if (res.ok) {
        setResetStep('done');
        setResetMessage(data.message);
      } else {
        setResetError(data.error || 'Could not reset password');
      }
    } catch {
      setResetError('Network error resetting password');
    } finally {
      setResetLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 sm:p-6 lg:p-8">
      <div className="max-w-4xl w-full grid md:grid-cols-12 bg-white rounded-2xl border border-brand-gray-light shadow-card-hover overflow-hidden">

        <div className="md:col-span-5 relative bg-brand-black p-8 text-white flex flex-col justify-between min-h-[460px]">
          <div>
            <Link to="/" className="inline-flex items-center gap-2.5 mb-8">
              <div className="w-9 h-9 rounded-full bg-brand-yellow flex items-center justify-center font-condensed font-bold text-brand-black text-base leading-none">
                CS
              </div>
              <span className="font-condensed text-xl tracking-wide text-white uppercase">CampusSync</span>
            </Link>

            <h2 className="heading-display text-3xl text-white mb-3">
              YOUR CAMPUS,<br />
              <span className="text-brand-yellow">ONE PORTAL.</span>
            </h2>
            <p className="text-white/60 text-xs leading-relaxed font-medium">
              Navigate buildings, book event passes, and stay connected with your campus community using a verified account.
            </p>
          </div>

          <div className="mt-8 space-y-3 border-t border-white/10 pt-5">
            <div className="flex items-start gap-2.5 text-xs text-white/80">
              <ShieldCheck size={16} className="text-brand-yellow shrink-0 mt-0.5" />
              <div>
                <div className="font-bold text-white">Protected Sessions</div>
                <div className="text-[11px] text-white/50">Short-lived access passes with HttpOnly cookie rotation &amp; instant device sign-out.</div>
              </div>
            </div>
            <div className="flex items-start gap-2.5 text-xs text-white/80">
              <Mail size={16} className="text-brand-yellow shrink-0 mt-0.5" />
              <div>
                <div className="font-bold text-white">Verified Campus Accounts</div>
                <div className="text-[11px] text-white/50">Email OTP verification and valid Indian mobile number checks on signup.</div>
              </div>
            </div>
          </div>
        </div>

        <div className="md:col-span-7 p-8 sm:p-12 flex flex-col justify-center">
          <div className="max-w-md mx-auto w-full space-y-6">
            <div>
              <h3 className="heading-display text-3xl text-brand-black">SIGN IN</h3>
              <p className="text-brand-gray text-xs mt-1">
                Enter your registered email address and password to continue.
              </p>
            </div>

            {infoMessage && (
              <div role="status" className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
                {infoMessage}
              </div>
            )}

            {pendingMessage && (
              <div role="alert" className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs font-semibold flex items-start gap-2.5">
                <Clock size={16} className="text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold">Approval Pending</div>
                  <div className="font-medium text-amber-800 mt-0.5">{pendingMessage}</div>
                </div>
              </div>
            )}

            {errorMessage && (
              <div role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
                {errorMessage}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="label-dbtm">Email Address</label>
                <div className="relative">
                  <Mail size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-brand-gray" />
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@gmail.com"
                    className="input-dbtm pl-9"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="label-dbtm mb-0">Password</label>
                  <button
                    type="button"
                    onClick={() => {
                      setShowResetModal(true);
                      setResetStep('request');
                      setResetEmail(email);
                      setResetOtp('');
                      setNewPassword('');
                      setResetError('');
                      setResetMessage('');
                    }}
                    className="text-[11px] font-bold text-brand-gray hover:text-brand-black cursor-pointer"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <Lock size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-brand-gray" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="input-dbtm pl-9 pr-10"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-brand-gray hover:text-brand-black cursor-pointer"
                  >
                    {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="btn-pill-yellow w-full justify-center cursor-pointer"
              >
                {loading ? 'SIGNING IN...' : 'SIGN IN'} <ArrowRight size={14} />
              </button>
            </form>

            <div className="text-center text-xs text-brand-gray pt-2 border-t border-brand-gray-light">
              New to CampusSync?{' '}
              <Link
                to={safeRedirect ? `/register?redirect=${encodeURIComponent(safeRedirect)}` : '/register'}
                className="font-bold text-brand-black hover:text-amber-600 transition-colors"
              >
                Create an account
              </Link>
            </div>
          </div>
        </div>
      </div>

      {showVerifyModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-brand-gray-light p-6 shadow-2xl space-y-4 relative">
            <button
              onClick={() => setShowVerifyModal(false)}
              aria-label="Close verification modal"
              className="absolute top-4 right-4 text-brand-gray hover:text-brand-black cursor-pointer"
            >
              <X size={18} />
            </button>

            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-full bg-brand-yellow flex items-center justify-center text-brand-black">
                <Mail size={16} />
              </div>
              <div>
                <h3 className="font-condensed text-xl tracking-wider text-brand-black">VERIFY YOUR EMAIL</h3>
                <p className="text-[11px] text-brand-gray">Enter the 6-digit code sent to {verifyEmail}</p>
              </div>
            </div>

            {verifyError && (
              <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
                {verifyError}
              </div>
            )}
            {verifyMessage && (
              <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold">
                {verifyMessage}
              </div>
            )}

            <form onSubmit={handleVerifyEmail} className="space-y-3">
              <div>
                <label className="label-dbtm">6-Digit Verification Code</label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={verifyOtp}
                  onChange={(e) => setVerifyOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="000000"
                  className="input-dbtm font-mono text-center text-lg tracking-[0.4em]"
                />
              </div>
              <button type="submit" disabled={verifyLoading || verifyOtp.length !== 6} className="btn-pill-yellow w-full justify-center">
                {verifyLoading ? 'VERIFYING...' : 'VERIFY EMAIL'}
              </button>
              <button
                type="button"
                disabled={resendCooldown > 0}
                onClick={handleResendVerify}
                className="w-full text-xs font-semibold text-brand-gray hover:text-brand-black disabled:opacity-50 cursor-pointer pt-1"
              >
                {resendCooldown > 0 ? `Resend code in ${resendCooldown}s` : 'Resend verification code'}
              </button>
            </form>
          </div>
        </div>
      )}

      {showResetModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-brand-gray-light p-6 shadow-2xl space-y-4 relative">
            <button
              onClick={() => setShowResetModal(false)}
              aria-label="Close password reset modal"
              className="absolute top-4 right-4 text-brand-gray hover:text-brand-black cursor-pointer"
            >
              <X size={18} />
            </button>

            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-full bg-brand-yellow flex items-center justify-center text-brand-black">
                <KeyRound size={16} />
              </div>
              <div>
                <h3 className="font-condensed text-xl tracking-wider text-brand-black">PASSWORD RESET</h3>
                <p className="text-[11px] text-brand-gray">Verified 6-digit code sent via Gmail SMTP</p>
              </div>
            </div>

            {resetError && (
              <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
                {resetError}
              </div>
            )}

            {resetMessage && (
              <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-medium">
                {resetMessage}
              </div>
            )}

            {resetStep === 'request' && (
              <form onSubmit={handleRequestOtp} className="space-y-3">
                <div>
                  <label className="label-dbtm">Registered Email</label>
                  <input
                    type="email"
                    required
                    value={resetEmail}
                    onChange={(e) => setResetEmail(e.target.value)}
                    placeholder="you@gmail.com"
                    className="input-dbtm"
                  />
                </div>
                <button type="submit" disabled={resetLoading} className="btn-pill-yellow w-full justify-center">
                  {resetLoading ? 'SENDING CODE...' : 'SEND RESET CODE'}
                </button>
              </form>
            )}

            {resetStep === 'verify' && (
              <form onSubmit={handleVerifyReset} className="space-y-3">
                <div>
                  <label className="label-dbtm">6-Digit Reset Code</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    value={resetOtp}
                    onChange={(e) => setResetOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="000000"
                    className="input-dbtm font-mono text-center tracking-[0.35em]"
                  />
                </div>
                <div>
                  <label className="label-dbtm">New Password</label>
                  <input
                    type="password"
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Min. 10 chars, upper, lower, number"
                    className="input-dbtm"
                  />
                  <div className="mt-2 grid grid-cols-2 gap-1 text-[10px]">
                    {[
                      ['length', '10+ characters'],
                      ['upper', 'Uppercase letter'],
                      ['lower', 'Lowercase letter'],
                      ['digit', 'Contains a number']
                    ].map(([key, label]) => (
                      <span
                        key={key}
                        className={`inline-flex items-center gap-1 ${resetPwdCheck.checks[key] ? 'text-emerald-700 font-semibold' : 'text-brand-gray'}`}
                      >
                        <Check size={11} /> {label}
                      </span>
                    ))}
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={resetLoading || !resetPwdCheck.valid || resetOtp.length !== 6}
                  className="btn-pill-black w-full justify-center disabled:opacity-50"
                >
                  {resetLoading ? 'UPDATING...' : 'UPDATE PASSWORD'}
                </button>
              </form>
            )}

            {resetStep === 'done' && (
              <div className="text-center space-y-3 py-2">
                <CheckCircle2 size={32} className="text-emerald-600 mx-auto" />
                <button onClick={() => setShowResetModal(false)} className="btn-pill-yellow w-full justify-center">
                  RETURN TO SIGN IN
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default Login;
