import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  User,
  Phone,
  ShieldCheck,
  KeyRound,
  MonitorSmartphone,
  LogOut,
  CheckCircle2,
  Trash2,
  Check
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiFetch, setSessionTokens } from '../lib/api';
import { normalizeIndianPhoneInput, evaluatePasswordStrength } from '../lib/validation';

const AccountPage = () => {
  const { user, updateUser, logout, logoutAll } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState((user?.phone || '').replace(/^\+91/, ''));
  const [profileMsg, setProfileMsg] = useState(null);
  const [profileSaving, setProfileSaving] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwdMsg, setPwdMsg] = useState(null);
  const [pwdSaving, setPwdSaving] = useState(false);

  const [sessions, setSessions] = useState([]);
  const [sessionsLoading, setSessionsLoading] = useState(true);
  const [sessionMsg, setSessionMsg] = useState(null);

  const pwdCheck = evaluatePasswordStrength(newPassword);
  const normalizedPhone = normalizeIndianPhoneInput(phone);

  const loadSessions = useCallback(async () => {
    setSessionsLoading(true);
    try {
      const res = await apiFetch('/api/auth/sessions');
      if (res.ok) {
        const data = await res.json();
        setSessions(data.sessions || []);
      } else {
        const data = await res.json().catch(() => ({}));
        setSessionMsg({ type: 'error', text: data.error || 'Could not load active sessions.' });
      }
    } catch {
      setSessionMsg({ type: 'error', text: 'Network error loading active sessions.' });
    } finally {
      setSessionsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user) {
      setName(user.name || '');
      setPhone((user.phone || '').replace(/^\+91/, ''));
      loadSessions();
    }
  }, [user, loadSessions]);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setProfileMsg(null);
    if (!normalizedPhone) {
      setProfileMsg({ type: 'error', text: 'Enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.' });
      return;
    }
    setProfileSaving(true);
    try {
      const res = await apiFetch('/api/users/me', {
        method: 'PATCH',
        body: JSON.stringify({ Name: name.trim(), Phone: normalizedPhone })
      });
      const data = await res.json();
      if (res.ok && data.user) {
        updateUser(data.user);
        setProfileMsg({ type: 'success', text: data.message || 'Profile saved.' });
      } else {
        setProfileMsg({ type: 'error', text: data.error || 'Could not update profile.' });
      }
    } catch {
      setProfileMsg({ type: 'error', text: 'Network error updating profile.' });
    } finally {
      setProfileSaving(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPwdMsg(null);
    if (!pwdCheck.valid) {
      setPwdMsg({ type: 'error', text: 'New password does not meet strength requirements.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwdMsg({ type: 'error', text: 'New passwords do not match.' });
      return;
    }
    setPwdSaving(true);
    try {
      const res = await apiFetch('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ Current_Password: currentPassword, New_Password: newPassword })
      });
      const data = await res.json();
      if (res.ok) {
        if (data.accessToken) setSessionTokens(data.accessToken, data.csrfToken || null);
        if (data.user) updateUser(data.user);
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
        setPwdMsg({ type: 'success', text: data.message });
        loadSessions();
      } else {
        setPwdMsg({ type: 'error', text: data.error || 'Failed to update password.' });
      }
    } catch {
      setPwdMsg({ type: 'error', text: 'Network error changing password.' });
    } finally {
      setPwdSaving(false);
    }
  };

  const handleRevokeSession = async (sessionId) => {
    setSessionMsg(null);
    const res = await apiFetch(`/api/auth/sessions/${sessionId}`, { method: 'DELETE' });
    const data = await res.json();
    if (res.ok) {
      if (data.revokedCurrent) {
        await logout();
        navigate('/login');
        return;
      }
      setSessionMsg({ type: 'success', text: 'Device session revoked.' });
      loadSessions();
    } else {
      setSessionMsg({ type: 'error', text: data.error || 'Failed to revoke session.' });
    }
  };

  const handleLogoutAll = async () => {
    await logoutAll();
    navigate('/login', { state: { infoMessage: 'Signed out from all devices.' } });
  };

  return (
    <div className="section-container pt-28 pb-16 max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="heading-display text-3xl sm:text-4xl text-brand-black">ACCOUNT &amp; SECURITY</h1>
          <p className="text-xs text-brand-gray mt-1">
            Manage your campus profile, password, and active login sessions.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="pill-badge bg-emerald-50 text-emerald-700 border border-emerald-200 inline-flex items-center gap-1">
            <CheckCircle2 size={12} /> Email Verified
          </span>
          <span className="pill-badge-yellow">{user?.role}</span>
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        <section className="p-6 rounded-2xl bg-white border border-brand-gray-light shadow-card space-y-4">
          <div className="flex items-center gap-2">
            <User size={18} className="text-amber-500" />
            <h2 className="font-bold text-base text-brand-black">Profile Details</h2>
          </div>

          {profileMsg && (
            <div className={`p-2.5 rounded-xl text-xs font-semibold border ${profileMsg.type === 'success' ? 'bg-emerald-50 border-emerald-200 text-emerald-700' : 'bg-red-50 border-red-200 text-red-700'}`}>
              {profileMsg.text}
            </div>
          )}

          <form onSubmit={handleSaveProfile} className="space-y-3">
            <div>
              <label className="label-dbtm">Email (Verified)</label>
              <input type="text" disabled value={user?.email || ''} className="input-dbtm bg-brand-off-white text-brand-gray" />
            </div>
            {user?.collegeId && (
              <div>
                <label className="label-dbtm">College / Enrollment ID</label>
                <input type="text" disabled value={user.collegeId} className="input-dbtm bg-brand-off-white text-brand-gray font-mono" />
              </div>
            )}
            <div>
              <label className="label-dbtm">Full Name</label>
              <input type="text" required value={name} onChange={(e) => setName(e.target.value)} className="input-dbtm" />
            </div>
            <div>
              <label className="label-dbtm">Indian Mobile Number</label>
              <div className="flex items-center gap-2">
                <span className="px-3 py-2.5 rounded-xl bg-brand-off-white border border-brand-gray-light text-xs font-bold">+91</span>
                <div className="relative flex-1">
                  <Phone size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-brand-gray" />
                  <input
                    type="tel"
                    inputMode="numeric"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="9876543210"
                    className="input-dbtm pl-9"
                  />
                </div>
              </div>
            </div>
            <button type="submit" disabled={profileSaving} className="btn-pill-yellow w-full justify-center cursor-pointer">
              {profileSaving ? 'SAVING...' : 'SAVE PROFILE'}
            </button>
          </form>
        </section>

        <section className="p-6 rounded-2xl bg-white border border-brand-gray-light shadow-card space-y-4">
          <div className="flex items-center gap-2">
            <KeyRound size={18} className="text-amber-500" />
            <h2 className="font-bold text-base text-brand-black">Change Password</h2>
          </div>

          {pwdMsg && (
            <div className={`p-2.5 rounded-xl text-xs font-semibold border ${pwdMsg.type === 'success' ? 'bg-emerald-50 border-emerald-200 text-emerald-700' : 'bg-red-50 border-red-200 text-red-700'}`}>
              {pwdMsg.text}
            </div>
          )}

          <form onSubmit={handleChangePassword} className="space-y-3">
            <div>
              <label className="label-dbtm">Current Password</label>
              <input
                type="password"
                required
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="input-dbtm"
              />
            </div>
            <div>
              <label className="label-dbtm">New Password</label>
              <input
                type="password"
                required
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="input-dbtm"
              />
            </div>
            <div>
              <label className="label-dbtm">Confirm New Password</label>
              <input
                type="password"
                required
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="input-dbtm"
              />
            </div>
            <div className="grid grid-cols-2 gap-1 text-[10px]">
              {[
                ['length', '10+ characters'],
                ['upper', 'Uppercase letter'],
                ['lower', 'Lowercase letter'],
                ['digit', 'Contains number']
              ].map(([k, label]) => (
                <span key={k} className={`inline-flex items-center gap-1 ${pwdCheck.checks[k] ? 'text-emerald-700 font-semibold' : 'text-brand-gray'}`}>
                  <Check size={11} /> {label}
                </span>
              ))}
            </div>
            <button type="submit" disabled={pwdSaving} className="btn-pill-black w-full justify-center cursor-pointer">
              {pwdSaving ? 'UPDATING...' : 'UPDATE PASSWORD'}
            </button>
          </form>
        </section>
      </div>

      <section className="p-6 rounded-2xl bg-white border border-brand-gray-light shadow-card space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <MonitorSmartphone size={18} className="text-amber-500" />
            <div>
              <h2 className="font-bold text-base text-brand-black">Active Login Sessions</h2>
              <p className="text-[11px] text-brand-gray">Protected with HttpOnly refresh cookie rotation. Revoke any unfamiliar device.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogoutAll}
            className="btn-pill-outline btn-pill-sm text-red-600 border-red-200 hover:bg-red-50 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut size={13} /> SIGN OUT ALL DEVICES
          </button>
        </div>

        {sessionMsg && (
          <div className={`p-2.5 rounded-xl text-xs font-semibold border ${sessionMsg.type === 'success' ? 'bg-emerald-50 border-emerald-200 text-emerald-700' : 'bg-red-50 border-red-200 text-red-700'}`}>
            {sessionMsg.text}
          </div>
        )}

        {sessionsLoading ? (
          <div className="text-xs text-brand-gray py-4">Loading active sessions...</div>
        ) : sessions.length === 0 ? (
          <div className="text-xs text-brand-gray py-4">No active sessions found.</div>
        ) : (
          <div className="divide-y divide-brand-gray-light border border-brand-gray-light rounded-xl overflow-hidden">
            {sessions.map((s) => (
              <div key={s.id} className="p-3.5 flex flex-wrap items-center justify-between gap-3 bg-white hover:bg-brand-off-white/40">
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-brand-black truncate max-w-md">{s.userAgent || 'Browser session'}</span>
                    {s.isCurrent && (
                      <span className="pill-badge bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px]">
                        <ShieldCheck size={10} className="inline mr-1" />CURRENT
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-brand-gray font-mono">
                    IP: {s.ipAddress} • Started: {new Date(s.createdAt).toLocaleString()} • Expires: {new Date(s.expiresAt).toLocaleDateString()}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleRevokeSession(s.id)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold border border-brand-gray-light text-red-600 hover:bg-red-50 cursor-pointer"
                >
                  <Trash2 size={12} /> Revoke
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

export default AccountPage;
