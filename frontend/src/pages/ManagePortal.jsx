import React, { useState, useEffect, useCallback } from 'react';
import {
  Calendar, CheckCircle2, XCircle, Scan, Megaphone, Users, Plus, X, Trash2, Edit3, IndianRupee
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import QrCameraScanner from '../components/QrCameraScanner';
import PaymentOrdersPanel from '../components/PaymentOrdersPanel';

function toDatetimeLocal(value) {
  if (!value) return '';
  const d = new Date(value);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const ManagePortal = () => {
  const { user } = useAuth();
  const isFaculty = user?.role === 'Faculty/Staff';
  const [activeTab, setActiveTab] = useState(isFaculty ? 'proposals' : 'events');
  const [events, setEvents] = useState([]);
  const [clubs, setClubs] = useState([]);
  const [locations, setLocations] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [recentScans, setRecentScans] = useState([]);
  const [students, setStudents] = useState([]);
  const [banner, setBanner] = useState(null);

  // Scanner state (Club Organizer venue check-in)
  const [scanInput, setScanInput] = useState('');
  const [gateName, setGateName] = useState('Event Venue Check-In Desk');
  const [scanResult, setScanResult] = useState(null);

  // Attendees modal
  const [attendeesModal, setAttendeesModal] = useState(null);

  // Edit / Reschedule Event modal
  const [editingEvent, setEditingEvent] = useState(null);
  const [editError, setEditError] = useState('');

  // Announcement form
  const [annForm, setAnnForm] = useState({
    Title: '',
    Message: '',
    Scope: isFaculty ? 'Department' : 'Club',
    Department: 'Information Technology',
    Club_id: ''
  });

  // New Club proposal form
  const [clubForm, setClubForm] = useState({ Club_name: '', Description: '' });

  const fetchData = useCallback(async () => {
    const requests = [
      apiFetch('/api/events?includeAll=true'),
      apiFetch('/api/clubs?includeAll=true'),
      apiFetch('/api/locations'),
      apiFetch('/api/announcements')
    ];
    if (isFaculty) {
      requests.push(Promise.resolve(null));
      requests.push(apiFetch('/api/users'));
    } else {
      requests.push(apiFetch('/api/events/audit-logs'));
    }

    const [evtRes, clubRes, locRes, annRes, logRes, userRes] = await Promise.all(requests);
    if (evtRes.ok) setEvents(await evtRes.json());
    if (clubRes.ok) {
      const clubRows = await clubRes.json();
      setClubs(clubRows);
      const myApprovedClubs = clubRows.filter(
        (c) => c.Status === 'Approved' && (user?.role === 'Admin' || c.Lead_user_id === user?.id)
      );
      if (myApprovedClubs.length > 0) {
        setAnnForm((prev) => ({ ...prev, Club_id: prev.Club_id || String(myApprovedClubs[0].Club_id) }));
      }
    }
    if (locRes.ok) setLocations(await locRes.json());
    if (annRes.ok) setAnnouncements(await annRes.json());
    if (logRes?.ok) setRecentScans(await logRes.json());
    if (userRes?.ok) setStudents(await userRes.json());
  }, [isFaculty, user?.id, user?.role]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleApproval = async (eventId, Approval_status) => {
    const res = await apiFetch(`/api/events/${eventId}/approval`, {
      method: 'PATCH',
      body: JSON.stringify({ Approval_status })
    });
    const data = await res.json();
    setBanner({ type: res.ok ? 'success' : 'error', text: data.message || data.error });
    if (res.ok) fetchData();
  };

  const handleSaveEditEvent = async (e) => {
    e.preventDefault();
    if (!editingEvent) return;
    setEditError('');
    const res = await apiFetch(`/api/events/${editingEvent.Event_id}`, {
      method: 'PUT',
      body: JSON.stringify({
        Title: editingEvent.Title,
        Description: editingEvent.Description,
        Location_id: Number(editingEvent.Location_id),
        Start_datetime: editingEvent.Start_datetime,
        End_datetime: editingEvent.End_datetime,
        Max_capacity: Number(editingEvent.Max_capacity),
        Status: editingEvent.Status
      })
    });
    const data = await res.json();
    if (res.ok) {
      setEditingEvent(null);
      setBanner({ type: 'success', text: 'Event updated successfully.' });
      fetchData();
    } else {
      setEditError(data.error || 'Failed to update event');
    }
  };

  const handleUpdateEventStatus = async (eventId, Status) => {
    try {
      const res = await apiFetch(`/api/events/${eventId}`, {
        method: 'PUT',
        body: JSON.stringify({ Status })
      });
      const data = await res.json();
      if (res.ok) {
        setBanner({ type: 'success', text: `Event updated to ${Status}.` });
        fetchData();
      } else {
        setBanner({ type: 'error', text: data.error || 'Could not update event status.' });
      }
    } catch {
      setBanner({ type: 'error', text: 'Network error updating event status.' });
    }
  };

  const handleViewAttendees = async (evt) => {
    try {
      const res = await apiFetch(`/api/events/${evt.Event_id}/attendees`);
      const data = await res.json();
      if (res.ok) {
        setAttendeesModal({ event: evt, tickets: data });
      } else {
        setBanner({ type: 'error', text: data.error || 'You are not authorized to view attendees for this event.' });
      }
    } catch {
      setBanner({ type: 'error', text: 'Network error loading attendees.' });
    }
  };

  const runScanValue = async (rawValue) => {
    const trimmed = String(rawValue || '').trim();
    if (!trimmed) return;
    setScanInput(trimmed);
    const res = await apiFetch('/api/events/scan', {
      method: 'POST',
      body: JSON.stringify({ ticketCode: trimmed, gateName })
    });
    const data = await res.json();
    setScanResult(data);
    if (data.valid) confetti({ particleCount: 70, spread: 70 });
    fetchData();
  };

  const handleScan = async (e) => {
    e.preventDefault();
    await runScanValue(scanInput);
  };

  const handlePostAnnouncement = async (e) => {
    e.preventDefault();
    try {
      const res = await apiFetch('/api/announcements', {
        method: 'POST',
        body: JSON.stringify(annForm)
      });
      const data = await res.json();
      if (res.ok) {
        setAnnForm((prev) => ({ ...prev, Title: '', Message: '' }));
        setBanner({ type: 'success', text: 'Announcement published to unified campus feed.' });
        fetchData();
      } else {
        setBanner({ type: 'error', text: data.error || 'Could not publish announcement.' });
      }
    } catch {
      setBanner({ type: 'error', text: 'Network error publishing announcement.' });
    }
  };

  const handleDeleteAnnouncement = async (id) => {
    try {
      const res = await apiFetch(`/api/announcements/${id}`, { method: 'DELETE' });
      const data = await res.json();
      if (res.ok) {
        setBanner({ type: 'success', text: 'Announcement removed.' });
        fetchData();
      } else {
        setBanner({ type: 'error', text: data.error || 'Could not remove announcement.' });
      }
    } catch {
      setBanner({ type: 'error', text: 'Network error removing announcement.' });
    }
  };

  const handleProposeClub = async (e) => {
    e.preventDefault();
    const res = await apiFetch('/api/clubs', {
      method: 'POST',
      body: JSON.stringify(clubForm)
    });
    const data = await res.json();
    if (res.ok) {
      setClubForm({ Club_name: '', Description: '' });
      setBanner({ type: 'success', text: 'Club proposal submitted for Admin approval.' });
      fetchData();
    } else {
      setBanner({ type: 'error', text: data.error || 'Could not propose club' });
    }
  };

  const handleStudentStatus = async (studentId, Status) => {
    const res = await apiFetch(`/api/users/${studentId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ Status })
    });
    const data = await res.json();
    setBanner({ type: res.ok ? 'success' : 'error', text: data.message || data.error });
    if (res.ok) fetchData();
  };

  const managedClubs = clubs.filter(
    (c) => c.Status === 'Approved' && (user?.role === 'Admin' || c.Lead_user_id === user?.id)
  );
  const canManageEvent = (evt) =>
    user?.role === 'Admin' || evt.Created_by === user?.id || evt.Club?.Lead_user_id === user?.id;
  const visibleEvents = isFaculty ? events : events.filter((evt) => canManageEvent(evt));
  const pendingProposals = events.filter((e) => e.Approval_status === 'Pending');
  const pendingStudents = students.filter((s) => s.Status === 'Pending');

  const tabs = isFaculty
    ? [
        { id: 'proposals', label: `EVENT PROPOSALS (${pendingProposals.length})`, icon: Calendar },
        { id: 'students', label: `STUDENT APPROVALS (${pendingStudents.length})`, icon: Users },
        { id: 'events', label: `ALL EVENTS (${events.length})`, icon: Calendar },
        { id: 'announcements', label: 'DEPARTMENT NOTICES', icon: Megaphone },
      ]
    : [
        { id: 'events', label: `MY & CLUB EVENTS (${visibleEvents.length})`, icon: Calendar },
        { id: 'payments', label: 'PAYMENTS & UTR', icon: IndianRupee },
        { id: 'scanner', label: 'VENUE CHECK-IN', icon: Scan },
        { id: 'announcements', label: 'CLUB NOTICES', icon: Megaphone },
        { id: 'clubs', label: 'REGISTER CLUB', icon: Plus },
      ];

  return (
    <div className="space-y-6 pb-12">
      <div className="p-6 sm:p-8 rounded-2xl bg-white border border-brand-gray-light shadow-card space-y-5">
        <div>
          <div className="pill-badge-yellow mb-2">{user?.role?.toUpperCase()} CONSOLE</div>
          <h1 className="heading-display text-3xl sm:text-4xl text-brand-black">
            {isFaculty ? 'FACULTY & DEPARTMENT PORTAL' : 'CLUB ORGANIZER PORTAL'}
          </h1>
          <p className="text-brand-gray text-sm font-medium mt-1">
            {isFaculty
              ? 'Verify pending student registrations, approve or reject student club event proposals, and publish department notices.'
              : 'Create, edit, reschedule, or cancel events, track registrations, perform gate check-ins, propose clubs, and post club announcements.'}
          </p>
        </div>

        <div className="p-1 rounded-2xl bg-brand-off-white border border-brand-gray-light flex flex-wrap gap-1">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-2 rounded-xl flex items-center gap-1.5 text-xs font-bold cursor-pointer transition-all ${
                  activeTab === tab.id ? 'bg-brand-black text-white' : 'text-brand-gray hover:text-brand-black'
                }`}
              >
                <Icon size={13} />
                <span className="font-condensed tracking-wider text-sm">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {banner && (
        <div
          role="alert"
          className={`fixed bottom-5 right-5 z-[60] max-w-sm p-4 rounded-2xl border shadow-2xl text-xs font-bold flex items-center justify-between gap-3 ${
            banner.type === 'error' ? 'bg-red-50 border-red-300 text-red-800' : 'bg-emerald-50 border-emerald-300 text-emerald-800'
          }`}
        >
          <span>{banner.text}</span>
          <button onClick={() => setBanner(null)} aria-label="Dismiss notification" className="cursor-pointer shrink-0"><X size={14} /></button>
        </div>
      )}

      {activeTab === 'proposals' && (
        <div className="space-y-4">
          {pendingProposals.length === 0 ? (
            <div className="p-12 text-center rounded-2xl bg-white border border-brand-gray-light text-sm text-brand-gray">
              No pending club event proposals right now.
            </div>
          ) : pendingProposals.map((evt) => (
            <div key={evt.Event_id} className="p-6 rounded-2xl bg-white border border-brand-gray-light shadow-card flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1">
                <span className="pill-badge bg-amber-50 text-amber-700 border border-amber-200">PENDING FACULTY APPROVAL</span>
                <h3 className="font-bold text-base text-brand-black">{evt.Title}</h3>
                <p className="text-xs text-brand-gray">{evt.Description}</p>
                <div className="text-xs text-brand-gray-dark font-medium">
                  {evt.Club?.Club_name} • {evt.CampusLocation?.Name} • {new Date(evt.Start_datetime).toLocaleString()}
                </div>
              </div>
              <div className="flex gap-2 shrink-0">
                <button onClick={() => handleApproval(evt.Event_id, 'Approved')} className="btn-pill-yellow btn-pill-sm">
                  APPROVE PROPOSAL
                </button>
                <button onClick={() => handleApproval(evt.Event_id, 'Rejected')} className="btn-pill-outline btn-pill-sm">
                  REJECT
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {activeTab === 'students' && isFaculty && (
        <div className="rounded-2xl overflow-hidden bg-white border border-brand-gray-light shadow-card">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-brand-off-white font-condensed text-[11px] uppercase tracking-widest text-brand-gray border-b border-brand-gray-light">
                <tr>
                  <th className="py-3.5 px-6">STUDENT</th>
                  <th className="py-3.5 px-6">ROLE</th>
                  <th className="py-3.5 px-6">COLLEGE ID</th>
                  <th className="py-3.5 px-6">STATUS</th>
                  <th className="py-3.5 px-6 text-right">VERIFICATION</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-brand-gray-light">
                {students.length === 0 ? (
                  <tr><td colSpan={5} className="py-8 text-center text-brand-gray">No student accounts found.</td></tr>
                ) : students.map((s) => (
                  <tr key={s.User_id} className="hover:bg-brand-off-white/50">
                    <td className="py-4 px-6">
                      <div className="font-bold text-brand-black">{s.Name}</div>
                      <div className="text-[11px] text-brand-gray">{s.Email}</div>
                    </td>
                    <td className="py-4 px-6 font-semibold">{s.Role?.Role_name}</td>
                    <td className="py-4 px-6 font-mono text-[11px] text-brand-gray">{s.College_id || '—'}</td>
                    <td className="py-4 px-6">
                      <span className={`pill-badge ${
                        s.Status === 'Active' ? 'bg-green-50 text-green-700 border border-green-200' :
                        s.Status === 'Rejected' || s.Status === 'Suspended' ? 'bg-red-50 text-red-700 border border-red-200' :
                        'bg-amber-50 text-amber-700 border border-amber-200'
                      }`}>
                        {s.Status.toUpperCase()}
                      </span>
                    </td>
                    <td className="py-4 px-6 text-right space-x-2">
                      {s.Status === 'Pending' && (
                        <button onClick={() => handleStudentStatus(s.User_id, 'Active')} className="btn-pill-yellow btn-pill-sm">
                          APPROVE
                        </button>
                      )}
                      {s.Status === 'Pending' && (
                        <button onClick={() => handleStudentStatus(s.User_id, 'Rejected')} className="btn-pill-outline btn-pill-sm text-red-600 border-red-200 hover:bg-red-50">
                          REJECT
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'events' && (
        <div className="rounded-2xl overflow-hidden bg-white border border-brand-gray-light shadow-card">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-brand-off-white font-condensed text-[11px] uppercase tracking-widest text-brand-gray border-b border-brand-gray-light">
                <tr>
                  <th className="py-3.5 px-6">EVENT</th>
                  <th className="py-3.5 px-6">VENUE</th>
                  <th className="py-3.5 px-6">SEATING</th>
                  <th className="py-3.5 px-6">STATUS</th>
                  <th className="py-3.5 px-6 text-right">ACTIONS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-brand-gray-light">
                {visibleEvents.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-brand-gray">
                      No events found for your clubs yet. Create an event from the Events page.
                    </td>
                  </tr>
                ) : visibleEvents.map((evt) => (
                  <tr key={evt.Event_id} className="hover:bg-brand-off-white/50">
                    <td className="py-4 px-6">
                      <div className="font-bold text-brand-black">{evt.Title}</div>
                      <div className="text-[11px] text-brand-gray">{evt.Club?.Club_name}</div>
                    </td>
                    <td className="py-4 px-6 text-brand-gray">{evt.CampusLocation?.Name}</td>
                    <td className="py-4 px-6 font-semibold">{evt.Current_rsvps} / {evt.Max_capacity}</td>
                    <td className="py-4 px-6 space-x-1">
                      <span className={`pill-badge ${
                        evt.Approval_status === 'Approved' ? 'bg-green-50 text-green-700' :
                        evt.Approval_status === 'Rejected' ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-700'
                      }`}>{evt.Approval_status.toUpperCase()}</span>
                      {evt.Status !== 'Active' && <span className="pill-badge bg-slate-100">{evt.Status.toUpperCase()}</span>}
                    </td>
                    <td className="py-4 px-6 text-right space-x-1.5">
                      <button onClick={() => handleViewAttendees(evt)} className="btn-pill-black btn-pill-sm">
                        ATTENDEES
                      </button>
                      {!isFaculty && canManageEvent(evt) && (
                        <button
                          onClick={() => {
                            setEditError('');
                            setEditingEvent({
                              Event_id: evt.Event_id,
                              Title: evt.Title,
                              Description: evt.Description,
                              Location_id: String(evt.Location_id),
                              Start_datetime: toDatetimeLocal(evt.Start_datetime),
                              End_datetime: toDatetimeLocal(evt.End_datetime),
                              Max_capacity: evt.Max_capacity,
                              Current_rsvps: evt.Current_rsvps || 0,
                              Status: evt.Status
                            });
                          }}
                          className="p-1.5 text-brand-black hover:bg-brand-off-white rounded-lg cursor-pointer"
                          title="Edit or reschedule event"
                        >
                          <Edit3 size={14} />
                        </button>
                      )}
                      {!isFaculty && canManageEvent(evt) && evt.Status === 'Active' && (
                        <button onClick={() => handleUpdateEventStatus(evt.Event_id, 'Cancelled')} className="btn-pill-outline btn-pill-sm">
                          CANCEL
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'payments' && !isFaculty && (
        <PaymentOrdersPanel onNotify={setBanner} />
      )}

      {activeTab === 'scanner' && (
        <div className="max-w-2xl mx-auto space-y-6">
          <div className="p-6 sm:p-8 rounded-2xl bg-white border border-brand-gray-light shadow-card space-y-5">
            <div>
              <h2 className="heading-display text-2xl text-brand-black flex items-center gap-2">
                <Scan size={20} className="text-brand-yellow" /> VENUE CHECK-IN SCANNER
              </h2>
              <p className="text-xs text-brand-gray">Scan an HMAC-signed QR pass with your camera or paste a code (<code>CS-...</code>).</p>
            </div>

            <QrCameraScanner elementId="manage-qr-reader" onScan={runScanValue} />

            <form onSubmit={handleScan} className="space-y-3">
              <div>
                <label className="label-dbtm">Venue / Gate</label>
                <select value={gateName} onChange={(e) => setGateName(e.target.value)} className="input-dbtm">
                  <option>Event Venue Check-In Desk</option>
                  {locations.map((l) => <option key={l.Location_id} value={`${l.Name} Gate`}>{l.Name} Gate</option>)}
                </select>
              </div>
              <div>
                <label className="label-dbtm">Ticket Code or Signed QR URL</label>
                <div className="flex gap-2">
                  <input
                    type="text" required value={scanInput}
                    onChange={(e) => setScanInput(e.target.value)}
                    placeholder="e.g. CS-A1B2C3D4E5F6 or v1...."
                    className="input-dbtm flex-1 font-mono"
                  />
                  <button type="submit" className="btn-pill-yellow">CHECK IN</button>
                </div>
              </div>
            </form>

            {scanResult && (
              <div className={`p-4 rounded-xl border text-xs space-y-1 ${
                scanResult.valid ? 'bg-green-50 border-green-200 text-green-800' : 'bg-red-50 border-red-200 text-red-800'
              }`}>
                <div className="flex items-center gap-2 font-bold">
                  {scanResult.valid ? <CheckCircle2 size={16} /> : <XCircle size={16} />}
                  <span>{scanResult.valid ? 'CHECK-IN RECORDED' : 'CHECK-IN REJECTED'}</span>
                </div>
                <div>{scanResult.valid ? `${scanResult.attendee} • ${scanResult.event}` : scanResult.error}</div>
              </div>
            )}
          </div>

          <div className="p-6 rounded-2xl bg-white border border-brand-gray-light shadow-card space-y-3">
            <h3 className="font-condensed text-sm tracking-widest text-brand-gray uppercase">Recent Gate Activity ({recentScans.length})</h3>
            {recentScans.length === 0 ? (
              <p className="text-xs text-brand-gray">No check-in scans recorded yet.</p>
            ) : (
              <div className="space-y-2">
                {recentScans.slice(0, 6).map((log) => (
                  <div key={log.log_id} className="flex items-center justify-between text-xs p-2.5 rounded-xl bg-brand-off-white">
                    <div>
                      <span className="font-bold text-brand-black">{log.EventTicket?.User?.Name || 'Unregistered Token'}</span>
                      <span className="text-brand-gray ml-2 font-mono text-[11px]">{log.EventTicket?.Ticket_code || ''}</span>
                    </div>
                    <span className={`pill-badge ${log.access_result === 'Granted' ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>
                      {log.access_result.toUpperCase()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'announcements' && (
        <div className="grid lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 p-6 rounded-2xl bg-white border border-brand-gray-light shadow-card space-y-4">
            <h3 className="font-condensed text-xl text-brand-black">
              {isFaculty ? 'POST DEPARTMENT ANNOUNCEMENT' : 'POST CLUB ANNOUNCEMENT'}
            </h3>
            <form onSubmit={handlePostAnnouncement} className="space-y-3">
              {isFaculty ? (
                <div>
                  <label className="label-dbtm">Department</label>
                  <input
                    type="text" required value={annForm.Department}
                    onChange={(e) => setAnnForm({ ...annForm, Department: e.target.value })}
                    className="input-dbtm"
                  />
                </div>
              ) : (
                <div>
                  <label className="label-dbtm">Club</label>
                  {managedClubs.length === 0 ? (
                    <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-xl p-2.5">
                      You don&apos;t lead an approved club yet. Submit a club proposal under &ldquo;Register Club&rdquo; first.
                    </p>
                  ) : (
                    <select
                      value={annForm.Club_id}
                      onChange={(e) => setAnnForm({ ...annForm, Club_id: e.target.value })}
                      className="input-dbtm"
                    >
                      {managedClubs.map((c) => <option key={c.Club_id} value={c.Club_id}>{c.Club_name}</option>)}
                    </select>
                  )}
                </div>
              )}
              <div>
                <label className="label-dbtm">Title</label>
                <input
                  type="text" required value={annForm.Title}
                  onChange={(e) => setAnnForm({ ...annForm, Title: e.target.value })}
                  className="input-dbtm" placeholder="Notice headline"
                />
              </div>
              <div>
                <label className="label-dbtm">Message</label>
                <textarea
                  rows={3} required value={annForm.Message}
                  onChange={(e) => setAnnForm({ ...annForm, Message: e.target.value })}
                  className="input-dbtm" placeholder="Announcement details..."
                />
              </div>
              <button
                type="submit"
                disabled={!isFaculty && managedClubs.length === 0}
                className="btn-pill-yellow w-full justify-center disabled:opacity-50"
              >
                PUBLISH ANNOUNCEMENT
              </button>
            </form>
          </div>

          <div className="lg:col-span-7 space-y-3">
            {announcements.map((a) => (
              <div key={a.Announcement_id} className="p-5 rounded-2xl bg-white border border-brand-gray-light shadow-card flex justify-between gap-4">
                <div className="space-y-1">
                  <span className="pill-badge-black text-[10px]">{a.Scope.toUpperCase()}</span>
                  <h4 className="font-bold text-sm text-brand-black">{a.Title}</h4>
                  <p className="text-xs text-brand-gray">{a.Message}</p>
                </div>
                {a.User_id === user?.id && (
                  <button onClick={() => handleDeleteAnnouncement(a.Announcement_id)} className="text-red-600 hover:bg-red-50 p-2 rounded-lg h-fit cursor-pointer">
                    <Trash2 size={14} />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'clubs' && (
        <div className="max-w-lg mx-auto p-6 sm:p-8 rounded-2xl bg-white border border-brand-gray-light shadow-card space-y-4">
          <h3 className="font-condensed text-2xl text-brand-black">REGISTER NEW CAMPUS CLUB</h3>
          <form onSubmit={handleProposeClub} className="space-y-3">
            <div>
              <label className="label-dbtm">Club Name</label>
              <input
                type="text" required value={clubForm.Club_name}
                onChange={(e) => setClubForm({ ...clubForm, Club_name: e.target.value })}
                className="input-dbtm" placeholder="e.g. Cybersecurity & CTF Society"
              />
            </div>
            <div>
              <label className="label-dbtm">Description &amp; Objectives</label>
              <textarea
                rows={3} required value={clubForm.Description}
                onChange={(e) => setClubForm({ ...clubForm, Description: e.target.value })}
                className="input-dbtm" placeholder="Club mission and planned activities..."
              />
            </div>
            <button type="submit" className="btn-pill-yellow w-full justify-center">SUBMIT CLUB FOR ADMIN APPROVAL</button>
          </form>
        </div>
      )}

      {editingEvent && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white border border-brand-gray-light p-6 sm:p-8 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="pill-badge-yellow mb-1">MANAGE EVENT</div>
                <h3 className="font-condensed text-2xl text-brand-black">EDIT / RESCHEDULE EVENT</h3>
              </div>
              <button onClick={() => setEditingEvent(null)} className="text-brand-gray hover:text-brand-black cursor-pointer">
                <X size={18} />
              </button>
            </div>
            {editError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-bold">{editError}</div>
            )}
            <form onSubmit={handleSaveEditEvent} className="space-y-3">
              <div>
                <label className="label-dbtm">Title</label>
                <input
                  type="text" required value={editingEvent.Title}
                  onChange={(e) => setEditingEvent({ ...editingEvent, Title: e.target.value })}
                  className="input-dbtm"
                />
              </div>
              <div>
                <label className="label-dbtm">Description</label>
                <textarea
                  rows={2} required value={editingEvent.Description}
                  onChange={(e) => setEditingEvent({ ...editingEvent, Description: e.target.value })}
                  className="input-dbtm"
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="label-dbtm">Venue</label>
                  <select
                    value={editingEvent.Location_id}
                    onChange={(e) => setEditingEvent({ ...editingEvent, Location_id: e.target.value })}
                    className="input-dbtm"
                  >
                    {locations.map((l) => <option key={l.Location_id} value={l.Location_id}>{l.Name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label-dbtm">Capacity</label>
                  <input
                    type="number" min={Math.max(1, editingEvent.Current_rsvps || 1)} max="5000" value={editingEvent.Max_capacity}
                    onChange={(e) => setEditingEvent({ ...editingEvent, Max_capacity: e.target.value })}
                    className="input-dbtm"
                  />
                </div>
                <div>
                  <label className="label-dbtm">Status</label>
                  <select
                    value={editingEvent.Status}
                    onChange={(e) => setEditingEvent({ ...editingEvent, Status: e.target.value })}
                    className="input-dbtm"
                  >
                    <option value="Active">Active</option>
                    <option value="Rescheduled">Rescheduled</option>
                    <option value="Cancelled">Cancelled</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label-dbtm">Start</label>
                  <input
                    type="datetime-local" required value={editingEvent.Start_datetime}
                    onChange={(e) => setEditingEvent({ ...editingEvent, Start_datetime: e.target.value })}
                    className="input-dbtm"
                  />
                </div>
                <div>
                  <label className="label-dbtm">End</label>
                  <input
                    type="datetime-local" required value={editingEvent.End_datetime}
                    onChange={(e) => setEditingEvent({ ...editingEvent, End_datetime: e.target.value })}
                    className="input-dbtm"
                  />
                </div>
              </div>
              <button type="submit" className="btn-pill-yellow w-full justify-center">SAVE EVENT CHANGES</button>
            </form>
          </div>
        </div>
      )}

      {attendeesModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white border border-brand-gray-light p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="pill-badge-yellow mb-1">ATTENDEES ({attendeesModal.tickets.length})</div>
                <h3 className="font-condensed text-xl text-brand-black">{attendeesModal.event.Title}</h3>
              </div>
              <button onClick={() => setAttendeesModal(null)} className="text-brand-gray hover:text-brand-black cursor-pointer">
                <X size={18} />
              </button>
            </div>
            <div className="max-h-72 overflow-y-auto divide-y divide-brand-gray-light text-xs">
              {attendeesModal.tickets.length === 0 ? (
                <p className="py-6 text-center text-brand-gray">No registrations yet.</p>
              ) : attendeesModal.tickets.map((t) => (
                <div key={t.Ticket_id} className="py-2.5 flex items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-brand-black">{t.User?.Name}</div>
                    <div className="font-mono text-[11px] text-brand-gray">
                      {t.Ticket_code} {t.User?.Email ? `• ${t.User.Email}` : ''}
                    </div>
                    {t.PaymentOrder && (
                      <div className="text-[10px] text-amber-700 font-semibold">
                        ₹{(Number(t.PaymentOrder.amount_paise || 0) / 100).toFixed(0)} • {t.PaymentOrder.status}
                      </div>
                    )}
                  </div>
                  <span className={`pill-badge shrink-0 ${t.Checked_in ? 'bg-green-50 text-green-700' : 'bg-slate-100 text-slate-700'}`}>
                    {t.Checked_in ? 'CHECKED IN' : t.RSVP_status.toUpperCase()}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ManagePortal;
