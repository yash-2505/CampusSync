import React, { useState, useEffect, useCallback } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import {
  CheckCircle2,
  XCircle,
  Clock,
  Calendar,
  MapPin,
  ShieldCheck,
  Ticket,
  Search,
  ArrowLeft,
  Lock
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { apiFetch } from '../lib/api';
import { useAuth } from '../context/AuthContext';

const VerifyPass = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQuery = searchParams.get('token') || searchParams.get('code') || '';
  const { user } = useAuth();

  const [lookupInput, setLookupInput] = useState(initialQuery);
  const [passData, setPassData] = useState(null);
  const [loading, setLoading] = useState(Boolean(initialQuery));
  const [error, setError] = useState('');
  const [admitFeedback, setAdmitFeedback] = useState(null);

  const fetchVerification = useCallback(async (input) => {
    const trimmed = (input || '').trim();
    if (!trimmed) {
      setPassData(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    setAdmitFeedback(null);
    try {
      const url = trimmed.startsWith('v1.')
        ? `/api/events/verify?token=${encodeURIComponent(trimmed)}`
        : `/api/events/verify/${encodeURIComponent(trimmed)}`;
      const res = await apiFetch(url, {}, false);
      const data = await res.json();
      if (res.ok) {
        setPassData(data);
      } else {
        setPassData(null);
        setError(data.error || 'Ticket not found');
      }
    } catch {
      setError('Could not connect to CampusSync verification server');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialQuery) {
      fetchVerification(initialQuery);
    }
  }, [initialQuery, fetchVerification]);

  const handleLookup = (e) => {
    e.preventDefault();
    const val = lookupInput.trim();
    if (!val) return;
    setSearchParams(val.startsWith('v1.') ? { token: val } : { code: val });
    fetchVerification(val);
  };

  const handleAdmitAtGate = async () => {
    const tokenOrCode = initialQuery.startsWith('v1.') ? initialQuery : passData?.Ticket_code;
    if (!tokenOrCode) return;
    const res = await apiFetch('/api/events/scan', {
      method: 'POST',
      body: JSON.stringify({ ticketCode: tokenOrCode, gateName: 'QR Pass Verification Desk' })
    });
    const data = await res.json();
    setAdmitFeedback(data);
    if (data.valid) {
      confetti({ particleCount: 70, spread: 70 });
      fetchVerification(tokenOrCode);
    }
  };

  const canAdmit = user && ['Admin', 'Club Organizer'].includes(user.role);

  return (
    <div className="pt-[96px] pb-20 px-4">
      <div className="max-w-xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <Link to="/events" className="inline-flex items-center gap-1.5 text-xs font-bold text-brand-gray hover:text-brand-black">
            <ArrowLeft size={14} /> Back to Events
          </Link>
          <span className="pill-badge-yellow">PASS VERIFICATION</span>
        </div>

        <form onSubmit={handleLookup} className="p-4 rounded-2xl bg-white border border-brand-gray-light shadow-card flex gap-2">
          <div className="relative flex-1">
            <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-brand-gray" />
            <input
              type="text"
              value={lookupInput}
              onChange={(e) => setLookupInput(e.target.value)}
              placeholder="Paste signed QR token or ticket code (e.g. CS-...)"
              className="input-dbtm pl-9 py-2.5 text-xs font-mono"
            />
          </div>
          <button type="submit" className="btn-pill-black btn-pill-sm cursor-pointer">
            VERIFY
          </button>
        </form>

        {loading && (
          <div className="p-10 rounded-2xl bg-white border border-brand-gray-light text-center text-xs font-bold text-brand-gray">
            VERIFYING PASS IN CAMPUSSYNC REGISTRY...
          </div>
        )}

        {error && !loading && (
          <div className="p-8 rounded-2xl bg-red-50 border border-red-200 text-center space-y-2">
            <XCircle size={32} className="text-red-600 mx-auto" />
            <h2 className="font-condensed text-2xl text-red-800">INVALID ADMISSION PASS</h2>
            <p className="text-xs text-red-700 font-medium">{error}</p>
          </div>
        )}

        {passData && !loading && (
          <div className="rounded-3xl bg-brand-black text-white border border-white/10 shadow-2xl overflow-hidden">
            <div className={`px-6 py-4 flex items-center justify-between ${
              passData.statusLabel === 'VALID PASS'
                ? 'bg-emerald-500 text-brand-black'
                : passData.statusLabel === 'ALREADY CHECKED IN'
                  ? 'bg-brand-yellow text-brand-black'
                  : 'bg-red-500 text-white'
            }`}>
              <div className="flex items-center gap-2 font-condensed text-xl tracking-wider">
                {passData.valid ? <CheckCircle2 size={20} /> : <Clock size={20} />}
                <span>{passData.statusLabel}</span>
              </div>
              <span className="font-mono text-xs font-bold">{passData.Ticket_code}</span>
            </div>

            <div className="p-6 sm:p-8 space-y-5">
              <div className="flex items-center justify-between gap-2">
                <div className="text-[11px] font-bold uppercase tracking-widest text-brand-yellow">
                  {passData.event?.Club?.Club_name || 'Ahmedabad University'}
                </div>
                {passData.signatureVerified && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                    <ShieldCheck size={11} /> HMAC VERIFIED
                  </span>
                )}
              </div>

              <h1 className="heading-display text-3xl text-white leading-tight">
                {passData.event?.Title}
              </h1>

              <div className="grid sm:grid-cols-2 gap-3 p-4 rounded-2xl bg-white/5 border border-white/10 text-xs">
                <div>
                  <div className="text-white/40 uppercase text-[10px] font-bold">Pass Holder</div>
                  {passData.piiVisible ? (
                    <>
                      <div className="font-bold text-sm text-white mt-0.5">{passData.attendeeName}</div>
                      <div className="text-brand-yellow text-[11px] font-semibold">{passData.attendeeRole}</div>
                    </>
                  ) : (
                    <div className="flex items-center gap-1.5 text-white/60 mt-1 text-[11px]">
                      <Lock size={12} /> Hidden on public view
                    </div>
                  )}
                </div>
                <div>
                  <div className="text-white/40 uppercase text-[10px] font-bold">Pass Status</div>
                  <div className="font-bold text-sm text-white mt-0.5">{passData.RSVP_status}</div>
                  <div className="text-white/60 text-[11px]">
                    {passData.Checked_in
                      ? `Checked in at ${new Date(passData.Check_in_time).toLocaleString()}`
                      : 'Not yet scanned at gate'}
                  </div>
                </div>
              </div>

              <div className="space-y-2 text-xs text-white/75">
                <div className="flex items-center gap-2">
                  <Calendar size={14} className="text-brand-yellow shrink-0" />
                  <span>{passData.event?.Start_datetime ? new Date(passData.event.Start_datetime).toLocaleString() : 'TBA'}</span>
                </div>
                <div className="flex items-center gap-2">
                  <MapPin size={14} className="text-brand-yellow shrink-0" />
                  <span>
                    {passData.event?.CampusLocation?.Name} ({passData.event?.CampusLocation?.Building_name} • {passData.event?.CampusLocation?.Floor_level})
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Ticket size={14} className="text-brand-yellow shrink-0" />
                  <span>Booked: {new Date(passData.Booked_at).toLocaleString()}</span>
                </div>
              </div>

              {admitFeedback && (
                <div className={`p-3 rounded-xl text-xs font-bold ${
                  admitFeedback.valid ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30' : 'bg-red-500/20 text-red-300 border border-red-400/30'
                }`}>
                  {admitFeedback.valid ? `Admitted at ${admitFeedback.time}` : admitFeedback.error}
                </div>
              )}

              {canAdmit && passData.piiVisible && passData.RSVP_status === 'Confirmed' && !passData.Checked_in && (
                <button onClick={handleAdmitAtGate} className="btn-pill-yellow w-full justify-center cursor-pointer">
                  <ShieldCheck size={15} /> MARK ADMITTED AT TURNSTILE
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default VerifyPass;
