import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { Mail, Lock, ArrowRight, KeyRound, X, CheckCircle2 } from 'lucide-react';
import { useAuth, DEMO_USERS } from '../context/AuthContext';
import { API_BASE } from '../lib/api';

export const Login = () => {
  const location = useLocation();
  const [email, setEmail] = useState(() => location.state?.email || '');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [infoMessage, setInfoMessage] = useState(() => location.state?.infoMessage || '');

  const [showResetModal, setShowResetModal] = useState(false);
  const [resetStep, setResetStep] = useState('request');
  const [resetEmail, setResetEmail] = useState('');
  const [resetOtp, setResetOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [devOtpHint, setDevOtpHint] = useState('');
  const [resetMessage, setResetMessage] = useState('');
  const [resetError, setResetError] = useState('');

  const navigate = useNavigate();
  const { login, demoLogin } = useAuth();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setErrorMessage('');
    try {
      const res = await fetch(`${API_BASE}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ Email: email, Password: password })
      });
      const data = await res.json();
      if (res.ok) {
        login(data.user, data.token);
        if (data.user.role === 'Admin') navigate('/admin');
        else if (data.user.role === 'Visitor') navigate('/map');
        else navigate('/');
      } else {
        setErrorMessage(data.error || 'Invalid credentials');
      }
    } catch (err) {
      console.error(err);
      setErrorMessage('Network connection error.');
    } finally {
      setLoading(false);
    }
  };

  const handleQuickDemo = async (type) => {
    setLoading(true);
    setErrorMessage('');
    try {
      const loggedUser = await demoLogin(type);
      if (loggedUser?.role === 'Admin') navigate('/admin');
      else if (loggedUser?.role === 'Visitor') navigate('/map');
      else navigate('/');
    } catch (err) {
      setErrorMessage(err.message || 'Demo authentication failed');
    } finally {
      setLoading(false);
    }
  };

  const handleRequestOtp = async (e) => {
    e.preventDefault();
    setResetError('');
    setResetMessage('');
    try {
      const res = await fetch(`${API_BASE}/api/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ Email: resetEmail })
      });
      const data = await res.json();
      if (res.ok) {
        setResetStep('verify');
        setResetMessage(data.message);
        if (data.devOtp) setDevOtpHint(data.devOtp);
      } else {
        setResetError(data.error || 'Could not generate OTP');
      }
    } catch {
      setResetError('Network error requesting OTP');
    }
  };

  const handleVerifyReset = async (e) => {
    e.preventDefault();
    setResetError('');
    try {
      const res = await fetch(`${API_BASE}/api/auth/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ Email: resetEmail, OTP_Token: resetOtp, New_Password: newPassword })
      });
      const data = await res.json();
      if (res.ok) {
        setResetStep('done');
        setResetMessage(data.message);
      } else {
        setResetError(data.error || 'OTP verification failed');
      }
    } catch {
      setResetError('Network error resetting password');
    }
  };

  const demoPersonas = [
    { type: 'dhairyaAilani', user: DEMO_USERS.dhairyaAilani, label: 'ADMIN', sub: DEMO_USERS.dhairyaAilani.email },
    { type: 'yash', user: DEMO_USERS.yash, label: 'ORGANIZER', sub: DEMO_USERS.yash.email },
    { type: 'sifan', user: DEMO_USERS.sifan, label: 'FACULTY', sub: DEMO_USERS.sifan.email },
    { type: 'bansi', user: DEMO_USERS.bansi, label: 'STUDENT', sub: DEMO_USERS.bansi.email },
    { type: 'jeet', user: DEMO_USERS.jeet, label: 'STUDENT', sub: DEMO_USERS.jeet.email },
    { type: 'dhairyaPatel', user: DEMO_USERS.dhairyaPatel, label: 'STUDENT', sub: DEMO_USERS.dhairyaPatel.email },
  ];

  const getInitials = (name = '') =>
    name.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase();

  return (
    <div className="min-h-screen flex items-center justify-center p-4 sm:p-6 lg:p-8">
      <div className="max-w-4xl w-full grid md:grid-cols-12 bg-white rounded-2xl border border-brand-gray-light shadow-card-hover overflow-hidden">

        <div className="md:col-span-5 relative bg-brand-black p-7 text-white flex flex-col justify-between min-h-[500px]">
          <div>
            <div className="flex items-center gap-2.5 mb-6">
              <div className="w-9 h-9 rounded-full bg-brand-yellow flex items-center justify-center font-condensed font-bold text-brand-black text-base leading-none">
                CS
              </div>
              <span className="font-condensed text-xl tracking-wide text-white uppercase">CampusSync</span>
            </div>

            <h2 className="heading-display text-3xl text-white mb-2">
              YOUR CAMPUS,<br />
              <span className="text-brand-yellow">ONE PORTAL.</span>
            </h2>
            <p className="text-white/50 text-xs leading-relaxed font-medium">
              Navigate buildings, discover events, and collect digital passes — all from a single platform.
            </p>
          </div>

          <div className="mt-5 space-y-2">
            <div className="text-[10px] font-condensed tracking-widest text-brand-yellow uppercase mb-2">
              INSTANT ROLE ACCESS (REAL JWT)
            </div>
            {demoPersonas.map(({ type, user: u, label, sub }) => (
              <button
                key={type}
                type="button"
                disabled={loading}
                onClick={() => handleQuickDemo(type)}
                className="w-full p-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-left flex items-center justify-between text-xs text-white transition-all cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-full bg-brand-yellow/20 border border-brand-yellow/40 text-brand-yellow flex items-center justify-center text-[10px] font-bold shrink-0">
                    {getInitials(u.name)}
                  </div>
                  <div>
                    <div className="font-bold text-xs leading-tight">{u.name}</div>
                    <div className="text-[10px] text-white/40">{sub}</div>
                  </div>
                </div>
                <span className="pill-badge-yellow text-[9px]">{label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="md:col-span-7 p-8 sm:p-12 flex flex-col justify-center">
          <div className="max-w-md mx-auto w-full space-y-6">
            <div>
              <h3 className="heading-display text-3xl text-brand-black">SIGN IN</h3>
              <p className="text-brand-gray text-xs mt-1">
                Enter your university email and password to continue.
              </p>
            </div>

            {infoMessage && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold">
                {infoMessage}
              </div>
            )}

            {errorMessage && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-600 text-xs font-bold space-y-1.5">
                <div>{errorMessage}</div>
                {errorMessage.toLowerCase().includes('denied') && (
                  <div>
                    <Link to="/register" className="underline text-brand-black hover:text-amber-600">
                      Register again with another role →
                    </Link>
                  </div>
                )}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="label-dbtm">University Email</label>
                <div className="relative">
                  <Mail size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-brand-gray" />
                  <input
                    type="email" required value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="bansi.gothi@campus.edu"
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
                      setResetError('');
                      setDevOtpHint('');
                    }}
                    className="text-[11px] font-bold text-brand-gray hover:text-brand-black cursor-pointer"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <Lock size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-brand-gray" />
                  <input
                    type="password" required value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="input-dbtm pl-9"
                  />
                </div>
                <div className="text-[11px] text-brand-gray mt-1">Default seeded password: password123</div>
              </div>

              <button
                type="submit" disabled={loading}
                className="btn-pill-yellow w-full justify-center cursor-pointer"
              >
                {loading ? 'AUTHENTICATING...' : 'SIGN IN'} <ArrowRight size={14} />
              </button>
            </form>

            <div className="text-center text-xs text-brand-gray pt-2 border-t border-brand-gray-light">
              New student or faculty?{' '}
              <Link to="/register" className="font-bold text-brand-black hover:text-brand-yellow transition-colors">
                Create an account
              </Link>
            </div>
          </div>
        </div>
      </div>

      {showResetModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-brand-gray-light p-6 shadow-2xl space-y-4 relative">
            <button
              onClick={() => setShowResetModal(false)}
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
                <p className="text-[11px] text-brand-gray">OTP verification via Password_Resets</p>
              </div>
            </div>

            {resetError && (
              <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-600 text-xs font-bold">
                {resetError}
              </div>
            )}

            {resetMessage && (
              <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-medium">
                {resetMessage}
                {devOtpHint && <div className="font-mono font-bold mt-1">Demo OTP: {devOtpHint}</div>}
              </div>
            )}

            {resetStep === 'request' && (
              <form onSubmit={handleRequestOtp} className="space-y-3">
                <div>
                  <label className="label-dbtm">Registered Email</label>
                  <input
                    type="email" required value={resetEmail}
                    onChange={(e) => setResetEmail(e.target.value)}
                    placeholder="bansi.gothi@campus.edu"
                    className="input-dbtm"
                  />
                </div>
                <button type="submit" className="btn-pill-yellow w-full justify-center">
                  SEND RESET OTP
                </button>
              </form>
            )}

            {resetStep === 'verify' && (
              <form onSubmit={handleVerifyReset} className="space-y-3">
                <div>
                  <label className="label-dbtm">6-Digit OTP Code</label>
                  <input
                    type="text" required value={resetOtp}
                    onChange={(e) => setResetOtp(e.target.value)}
                    placeholder="123456"
                    className="input-dbtm font-mono"
                  />
                </div>
                <div>
                  <label className="label-dbtm">New Password</label>
                  <input
                    type="password" required minLength={6} value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="input-dbtm"
                  />
                </div>
                <button type="submit" className="btn-pill-black w-full justify-center">
                  UPDATE PASSWORD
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
