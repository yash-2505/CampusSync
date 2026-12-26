import React, { useState, useEffect, useCallback } from 'react';
import {
  Shield, Calendar, Users, Plus, Search, CheckCircle2,
  XCircle, Activity, Building2, Trash2, Scan,
  Clock, ShieldCheck, X, Edit3, Megaphone, Award, IndianRupee
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { apiFetch } from '../lib/api';
import QrCameraScanner from '../components/QrCameraScanner';
import PaymentOrdersPanel from '../components/PaymentOrdersPanel';

function toDatetimeLocal(value) {
  if (!value) return '';
  const d = new Date(value);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export const AdminDashboard = () => {
  const [activeTab, setActiveTab] = useState('overview');
  const [locations, setLocations] = useState([]);
  const [events, setEvents] = useState([]);
  const [categories, setCategories] = useState([]);
  const [users, setUsers] = useState([]);
  const [clubs, setClubs] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFloor, setSelectedFloor] = useState('All');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [userRoleFilter, setUserRoleFilter] = useState('All');
  const [userStatusFilter, setUserStatusFilter] = useState('All');

  // Location modal (Create / Edit)
  const [showLocationModal, setShowLocationModal] = useState(false);
  const [editingLocationId, setEditingLocationId] = useState(null);
  const [locationForm, setLocationForm] = useState({
    Name: '', Building_name: '', Floor_level: '1st Floor',
    Category_id: '1', Latitude: 23.0373, Longitude: 72.5528, Details_popup: ''
  });

  // Event Edit / Reschedule modal
  const [editingEvent, setEditingEvent] = useState(null);
  const [editEventError, setEditEventError] = useState('');

  // Reject user modal (optional reason emailed to user)
  const [rejectingUser, setRejectingUser] = useState(null);
  const [rejectReason, setRejectReason] = useState('Please verify your college enrollment details and re-apply.');

  // Scanner state
  const [scanInput, setScanInput] = useState('');
  const [gateName, setGateName] = useState('SEAS & GICT Turnstile #1');
  const [scanResult, setScanResult] = useState(null);

  // Attendees modal
  const [attendeesModal, setAttendeesModal] = useState(null);

  // Announcement form
  const [annForm, setAnnForm] = useState({ Title: '', Message: '', Scope: 'Campus', Department: 'Campus Operations' });

  const fetchData = useCallback(async () => {
    try {
      const [locRes, evtRes, catRes, userRes, clubRes, logRes, annRes] = await Promise.all([
        apiFetch('/api/locations'),
        apiFetch('/api/events?includeAll=true'),
        apiFetch('/api/locations/categories'),
        apiFetch('/api/users'),
        apiFetch('/api/clubs?includeAll=true'),
        apiFetch('/api/events/audit-logs'),
        apiFetch('/api/announcements')
      ]);

      if (locRes.ok) setLocations(await locRes.json());
      if (evtRes.ok) setEvents(await evtRes.json());
      if (catRes.ok) setCategories(await catRes.json());
      if (userRes.ok) setUsers(await userRes.json());
      if (clubRes.ok) setClubs(await clubRes.json());
      if (logRes.ok) setAuditLogs(await logRes.json());
      if (annRes.ok) setAnnouncements(await annRes.json());
    } catch (err) {
      console.error('Failed to load admin data:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleSaveLocation = async (e) => {
    e.preventDefault();
    const path = editingLocationId ? `/api/locations/${editingLocationId}` : '/api/locations';
    const method = editingLocationId ? 'PUT' : 'POST';
    const res = await apiFetch(path, { method, body: JSON.stringify(locationForm) });
    if (res.ok) {
      setShowLocationModal(false);
      setEditingLocationId(null);
      setLocationForm({ Name: '', Building_name: '', Floor_level: '1st Floor', Category_id: '1', Latitude: 23.0373, Longitude: 72.5528, Details_popup: '' });
      setBanner({ type: 'success', text: editingLocationId ? 'Location updated.' : 'New campus location added.' });
      fetchData();
    } else {
      const data = await res.json();
      setBanner({ type: 'error', text: data.error || 'Failed to save location' });
    }
  };

  const handleDeleteLocation = async (id) => {
    const res = await apiFetch(`/api/locations/${id}`, { method: 'DELETE' });
    const data = await res.json();
    if (res.ok) {
      setBanner({ type: 'success', text: 'Location deleted.' });
      fetchData();
    } else {
      setBanner({ type: 'error', text: data.error || 'Could not delete location' });
    }
  };

  const handleUserStatus = async (id, Status) => {
    const res = await apiFetch(`/api/users/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ Status })
    });
    const data = await res.json();
    setBanner({ type: res.ok ? 'success' : 'error', text: data.message || data.error });
    if (res.ok) fetchData();
  };

  const handleDeleteUser = async (id) => {
    const res = await apiFetch(`/api/users/${id}`, { method: 'DELETE' });
    const data = await res.json();
    setBanner({ type: res.ok ? 'success' : 'error', text: data.message || data.error });
    if (res.ok) fetchData();
  };

  const handleClubStatus = async (id, Status) => {
    try {
      const res = await apiFetch(`/api/clubs/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ Status })
      });
      const data = await res.json();
      if (res.ok) {
        setBanner({ type: 'success', text: `Club marked as ${Status}.` });
        fetchData();
      } else {
        setBanner({ type: 'error', text: data.error || 'Could not update club status.' });
      }
    } catch {
      setBanner({ type: 'error', text: 'Network error updating club status.' });
    }
  };

  const handleEventApproval = async (id, Approval_status) => {
    const res = await apiFetch(`/api/events/${id}/approval`, {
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
    setEditEventError('');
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
      setEditEventError(data.error || 'Failed to update event');
    }
  };

  const handleEventScheduleStatus = async (id, Status) => {
    try {
      const res = await apiFetch(`/api/events/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ Status })
      });
      const data = await res.json();
      if (res.ok) {
        setBanner({ type: 'success', text: `Event status set to ${Status}.` });
        fetchData();
      } else {
        setBanner({ type: 'error', text: data.error || 'Failed to update event status.' });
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
        setBanner({ type: 'error', text: data.error || 'Could not load event attendees.' });
      }
    } catch {
      setBanner({ type: 'error', text: 'Network error loading event attendees.' });
    }
  };

  const runScanValue = async (rawValue) => {
    const code = String(rawValue || '').trim();
    if (!code) return;
    setScanInput(code);
    try {
      const res = await apiFetch('/api/events/scan', {
        method: 'POST',
        body: JSON.stringify({ ticketCode: code, gateName })
      });
      const data = await res.json();
      setScanResult(data);
      if (data.valid) {
        confetti({ particleCount: 75, spread: 80, origin: { y: 0.5 } });
      }
      fetchData();
    } catch {
      setScanResult({ valid: false, code, error: 'Network error communicating with turnstile engine' });
    }
  };

  const handleRealScan = async (e) => {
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
        setAnnForm({ Title: '', Message: '', Scope: 'Campus', Department: 'Campus Operations' });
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

  const handleToggleAdminPerm = async (targetUser, field) => {
    try {
      const currentVal = Boolean(targetUser.Admin?.[field]);
      const res = await apiFetch(`/api/users/${targetUser.User_id}/admin-permissions`, {
        method: 'PATCH',
        body: JSON.stringify({ [field]: !currentVal })
      });
      const data = await res.json();
      if (res.ok) {
        setBanner({ type: 'success', text: `Updated ${field.replace(/_/g, ' ')} for ${targetUser.Name}.` });
        fetchData();
      } else {
        setBanner({ type: 'error', text: data.error || 'Could not update admin permissions.' });
      }
    } catch {
      setBanner({ type: 'error', text: 'Network error updating admin permissions.' });
    }
  };

  const totalCapacity = events.reduce((sum, e) => sum + (e.Max_capacity || 0), 0);
  const totalRsvps = events.reduce((sum, e) => sum + (e.Current_rsvps || 0), 0);

  const filteredLocations = locations.filter((loc) => {
    const matchesSearch = !searchQuery || loc.Name.toLowerCase().includes(searchQuery.toLowerCase()) || loc.Building_name.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesFloor = selectedFloor === 'All' || loc.Floor_level.includes(selectedFloor);
    const matchesCat = selectedCategory === 'All' || loc.LocationCategory?.Category_name === selectedCategory;
    return matchesSearch && matchesFloor && matchesCat;
  });

  const pendingUsersCount = users.filter((u) => u.Status === 'Pending').length;

  const adminTabs = [
    { id: 'overview', label: 'OVERVIEW', icon: Activity },
    { id: 'users', label: `USERS (${users.length})`, icon: Users, badge: pendingUsersCount > 0 ? `${pendingUsersCount} NEW` : null },
    { id: 'clubs', label: `CLUBS (${clubs.length})`, icon: Award },
    { id: 'locations', label: `FACILITIES (${locations.length})`, icon: Building2 },
    { id: 'events', label: `EVENTS (${events.length})`, icon: Calendar },
    { id: 'payments', label: 'PAYMENTS', icon: IndianRupee },
    { id: 'scanner', label: 'SCANNER', icon: Scan, badge: 'LIVE' },
    { id: 'logs', label: `AUDIT (${auditLogs.length})`, icon: Shield },
    { id: 'announcements', label: 'NOTICES', icon: Megaphone },
  ];

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="text-center">
          <div className="w-12 h-12 rounded-full bg-brand-yellow animate-pulse mx-auto mb-4"></div>
          <p className="font-condensed text-xl tracking-wider text-brand-gray">LOADING ADMIN DATA...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-12">

      <div className="p-6 sm:p-8 rounded-2xl bg-white border border-brand-gray-light shadow-card space-y-5">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div>
            <h1 className="heading-display text-3xl sm:text-4xl text-brand-black mb-1">CAMPUS OPERATIONS</h1>
            <p className="text-brand-gray text-sm font-medium max-w-xl">
              Approve users &amp; clubs, manage Ahmedabad University map facilities, moderate events, run turnstile scans, and inspect audit logs.
            </p>
          </div>
        </div>

        <div className="p-1 rounded-2xl bg-brand-off-white border border-brand-gray-light flex flex-wrap items-center gap-1">
          {adminTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-2 rounded-xl flex items-center gap-1.5 transition-all cursor-pointer text-xs font-bold ${
                  isActive ? 'bg-brand-black text-white' : 'text-brand-gray hover:text-brand-black'
                }`}
              >
                <Icon size={13} />
                <span className="font-condensed tracking-wider text-sm">{tab.label}</span>
                {tab.badge && (
                  <span className="ml-1 px-1.5 py-0.5 rounded-full text-[9px] bg-brand-yellow text-brand-black font-extrabold">
                    {tab.badge}
                  </span>
                )}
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

      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {[
              { label: 'CAMPUS FACILITIES', value: `${locations.length} POIs`, sub: 'Inside Ahmedabad University', icon: Building2, accent: 'bg-brand-yellow' },
              { label: 'EVENT RSVPS', value: `${totalRsvps} Passes`, sub: `Across ${events.length} scheduled events`, icon: Users, accent: 'bg-green-400' },
              { label: 'CAPACITY LOAD', value: `${totalCapacity ? Math.round((totalRsvps / totalCapacity) * 100) : 0}%`, sub: 'Room quota utilization', icon: Activity, accent: 'bg-purple-400' },
              { label: 'REGISTERED USERS', value: `${users.length} Accounts`, sub: `${users.filter((u) => u.Status === 'Pending').length} pending approval`, icon: ShieldCheck, accent: 'bg-emerald-400' },
            ].map((stat, i) => (
              <div key={i} className="p-6 rounded-2xl bg-white border border-brand-gray-light shadow-card space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-condensed text-xs tracking-widest text-brand-gray">{stat.label}</span>
                  <div className={`w-8 h-8 rounded-full ${stat.accent} flex items-center justify-center`}>
                    <stat.icon size={14} className="text-brand-black" />
                  </div>
                </div>
                <div className="heading-display text-2xl text-brand-black">{stat.value}</div>
                <p className="text-[11px] text-brand-gray">{stat.sub}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="p-6 rounded-2xl bg-white border border-brand-gray-light shadow-card space-y-4">
              <div className="flex items-center justify-between border-b border-brand-gray-light pb-3">
                <h3 className="font-condensed text-lg tracking-wider text-brand-black flex items-center gap-2">
                  <Clock size={16} className="text-brand-yellow" /> RECENT TURNSTILE AUDIT LOGS
                </h3>
                <button onClick={() => setActiveTab('logs')} className="text-xs font-bold text-brand-yellow hover:text-brand-black transition-colors cursor-pointer">
                  VIEW ALL
                </button>
              </div>
              <div className="space-y-2">
                {auditLogs.length === 0 ? (
                  <p className="text-xs text-brand-gray py-3">No gate scans recorded yet. Claim a pass as a Student and scan it in Gate Scanner.</p>
                ) : auditLogs.slice(0, 4).map((log) => (
                  <div key={log.log_id} className="flex items-start justify-between text-xs p-2.5 rounded-xl hover:bg-brand-off-white">
                    <div>
                      <div className="font-bold text-brand-black">
                        {log.gate_name} • <span className={log.access_result === 'Granted' ? 'text-emerald-600' : 'text-red-600'}>{log.access_result}</span>
                      </div>
                      <div className="text-brand-gray text-[11px]">
                        {log.EventTicket ? `${log.EventTicket.User?.Name} (${log.EventTicket.Ticket_code})` : 'Unregistered Token'}
                      </div>
                    </div>
                    <span className="text-[10px] text-brand-gray">{new Date(log.scanned_at).toLocaleTimeString()}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="p-6 rounded-2xl bg-white border border-brand-gray-light shadow-card space-y-4">
              <div className="flex items-center justify-between border-b border-brand-gray-light pb-3">
                <h3 className="font-condensed text-lg tracking-wider text-brand-black flex items-center gap-2">
                  <Scan size={16} className="text-brand-yellow" /> GATE SCANNER
                </h3>
                <button onClick={() => setActiveTab('scanner')} className="text-xs font-bold text-brand-yellow hover:text-brand-black transition-colors cursor-pointer">
                  OPEN
                </button>
              </div>
              <p className="text-xs text-brand-gray">
                Validate real Student &amp; Visitor QR passes (supports ticket codes like <code>CS-...</code> or signed QR payloads) against SQLite.
              </p>
              <div className="p-3 rounded-xl bg-brand-off-white text-xs font-medium flex items-center justify-between">
                <span className="text-brand-gray-dark">{totalRsvps} active pass(es) currently issued</span>
                <button
                  onClick={() => setActiveTab('scanner')}
                  className="btn-pill-yellow btn-pill-sm cursor-pointer"
                >
                  OPEN SCANNER
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'users' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {['All', 'Club Organizer', 'Faculty/Staff', 'Student', 'Visitor', 'Admin'].map((roleOpt) => (
                <button
                  key={roleOpt}
                  onClick={() => setUserRoleFilter(roleOpt)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
                    userRoleFilter === roleOpt
                      ? 'bg-brand-black text-white'
                      : 'bg-white text-brand-gray border border-brand-gray-light hover:border-brand-black hover:text-brand-black'
                  }`}
                >
                  {roleOpt === 'All' ? 'All Roles' : roleOpt}
                </button>
              ))}
            </div>
            <select
              value={userStatusFilter}
              onChange={(e) => setUserStatusFilter(e.target.value)}
              className="input-dbtm py-2 text-xs rounded-full w-auto"
            >
              <option value="All">All Statuses</option>
              <option value="Pending">Pending Approval ({pendingUsersCount})</option>
              <option value="Active">Active</option>
              <option value="Rejected">Rejected</option>
              <option value="Suspended">Suspended</option>
            </select>
          </div>

          <div className="rounded-2xl overflow-hidden bg-white border border-brand-gray-light shadow-card">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-brand-off-white font-condensed text-[11px] uppercase tracking-widest text-brand-gray border-b border-brand-gray-light">
                  <tr>
                    <th className="py-3.5 px-6">USER</th>
                    <th className="py-3.5 px-6">REQUESTED ROLE</th>
                    <th className="py-3.5 px-6">PHONE</th>
                    <th className="py-3.5 px-6">STATUS</th>
                    <th className="py-3.5 px-6 text-right">ACTIONS</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-brand-gray-light">
                  {users
                    .filter((u) => (userRoleFilter === 'All' || u.Role?.Role_name === userRoleFilter) && (userStatusFilter === 'All' || u.Status === userStatusFilter))
                    .map((u) => (
                    <tr key={u.User_id} className="hover:bg-brand-off-white/50">
                      <td className="py-4 px-6">
                        <div className="font-bold text-brand-black">{u.Name}</div>
                        <div className="text-[11px] text-brand-gray">{u.Email}</div>
                      </td>
                      <td className="py-4 px-6 font-semibold">{u.Role?.Role_name}</td>
                      <td className="py-4 px-6 font-mono text-[11px] text-brand-gray">{u.Phone || '—'}</td>
                      <td className="py-4 px-6">
                        <span className={`pill-badge ${
                          u.Status === 'Active' ? 'bg-green-50 text-green-700 border border-green-200' :
                          u.Status === 'Rejected' || u.Status === 'Suspended' ? 'bg-red-50 text-red-700 border border-red-200' :
                          'bg-amber-50 text-amber-700 border border-amber-200'
                        }`}>
                          {u.Status.toUpperCase()}
                        </span>
                      </td>
                      <td className="py-4 px-6 text-right space-x-2">
                        {u.Role?.Role_name === 'Admin' && (
                          <div className="inline-flex flex-wrap items-center justify-end gap-1.5 mr-2">
                            <button
                              type="button"
                              onClick={() => handleToggleAdminPerm(u, 'can_approve_events')}
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold border cursor-pointer ${
                                u.Admin?.can_approve_events
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : 'bg-slate-100 text-slate-500 border-slate-200'
                              }`}
                              title="Toggle event approval privilege"
                            >
                              {u.Admin?.can_approve_events ? 'Events: On' : 'Events: Off'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleAdminPerm(u, 'can_modify_facilities')}
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold border cursor-pointer ${
                                u.Admin?.can_modify_facilities
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : 'bg-slate-100 text-slate-500 border-slate-200'
                              }`}
                              title="Toggle facility modification privilege"
                            >
                              {u.Admin?.can_modify_facilities ? 'Facilities: On' : 'Facilities: Off'}
                            </button>
                          </div>
                        )}
                        {u.Status !== 'Active' && (
                          <button onClick={() => handleUserStatus(u.User_id, 'Active')} className="btn-pill-yellow btn-pill-sm">
                            APPROVE
                          </button>
                        )}
                        {u.Status === 'Pending' && u.Role?.Role_name !== 'Admin' && (
                          <button
                            onClick={() => {
                              setRejectReason('Please verify your college enrollment details and re-apply.');
                              setRejectingUser(u);
                            }}
                            className="btn-pill-outline btn-pill-sm text-red-600 border-red-200 hover:bg-red-50"
                          >
                            REJECT
                          </button>
                        )}
                        {u.Status === 'Active' && u.Role?.Role_name !== 'Admin' && (
                          <button onClick={() => handleUserStatus(u.User_id, 'Suspended')} className="btn-pill-outline btn-pill-sm">
                            SUSPEND
                          </button>
                        )}
                        {u.Role?.Role_name !== 'Admin' && (
                          <button onClick={() => handleDeleteUser(u.User_id)} className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg cursor-pointer" title="Delete User">
                            <Trash2 size={14} />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'clubs' && (
        <div className="rounded-2xl overflow-hidden bg-white border border-brand-gray-light shadow-card">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-brand-off-white font-condensed text-[11px] uppercase tracking-widest text-brand-gray border-b border-brand-gray-light">
                <tr>
                  <th className="py-3.5 px-6">CLUB NAME</th>
                  <th className="py-3.5 px-6">LEAD ORGANIZER</th>
                  <th className="py-3.5 px-6">STATUS</th>
                  <th className="py-3.5 px-6 text-right">MODERATION</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-brand-gray-light">
                {clubs.map((c) => (
                  <tr key={c.Club_id} className="hover:bg-brand-off-white/50">
                    <td className="py-4 px-6">
                      <div className="font-bold text-brand-black">{c.Club_name}</div>
                      <div className="text-[11px] text-brand-gray max-w-md truncate">{c.Description}</div>
                    </td>
                    <td className="py-4 px-6 text-brand-gray">{c.User?.Name}</td>
                    <td className="py-4 px-6">
                      <span className={`pill-badge ${
                        c.Status === 'Approved' ? 'bg-green-50 text-green-700 border border-green-200' :
                        c.Status === 'Rejected' ? 'bg-red-50 text-red-700 border border-red-200' :
                        'bg-amber-50 text-amber-700 border border-amber-200'
                      }`}>{c.Status.toUpperCase()}</span>
                    </td>
                    <td className="py-4 px-6 text-right space-x-2">
                      {c.Status !== 'Approved' && (
                        <button onClick={() => handleClubStatus(c.Club_id, 'Approved')} className="btn-pill-yellow btn-pill-sm">APPROVE</button>
                      )}
                      {c.Status !== 'Rejected' && (
                        <button onClick={() => handleClubStatus(c.Club_id, 'Rejected')} className="btn-pill-outline btn-pill-sm">REJECT</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'locations' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative w-full sm:w-64">
                <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-brand-gray" />
                <input
                  type="text" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search venues..." className="input-dbtm pl-9 py-2.5 text-xs rounded-full"
                />
              </div>
              <select value={selectedFloor} onChange={(e) => setSelectedFloor(e.target.value)} className="input-dbtm py-2.5 text-xs rounded-full w-auto">
                <option value="All">All Floors</option>
                <option value="Ground">Ground</option>
                <option value="1st">1st Floor</option>
                <option value="2nd">2nd Floor</option>
                <option value="3rd">3rd Floor</option>
              </select>
              <select value={selectedCategory} onChange={(e) => setSelectedCategory(e.target.value)} className="input-dbtm py-2.5 text-xs rounded-full w-auto">
                <option value="All">All Categories</option>
                {categories.map((c) => <option key={c.Category_id} value={c.Category_name}>{c.Category_name}</option>)}
              </select>
            </div>
            <button
              onClick={() => {
                setEditingLocationId(null);
                setLocationForm({ Name: '', Building_name: '', Floor_level: '1st Floor', Category_id: String(categories[0]?.Category_id || 1), Latitude: 23.0373, Longitude: 72.5528, Details_popup: '' });
                setShowLocationModal(true);
              }}
              className="btn-pill-yellow btn-pill-sm cursor-pointer"
            >
              <Plus size={14} /> REGISTER LOCATION
            </button>
          </div>

          <div className="rounded-2xl overflow-hidden bg-white border border-brand-gray-light shadow-card">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-brand-off-white font-condensed text-[11px] uppercase tracking-widest text-brand-gray border-b border-brand-gray-light">
                  <tr>
                    <th className="py-3.5 px-6">VENUE</th>
                    <th className="py-3.5 px-6">BUILDING</th>
                    <th className="py-3.5 px-6">FLOOR</th>
                    <th className="py-3.5 px-6">CATEGORY</th>
                    <th className="py-3.5 px-6">GPS</th>
                    <th className="py-3.5 px-6 text-right">ACTIONS</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-brand-gray-light">
                  {filteredLocations.map((loc) => (
                    <tr key={loc.Location_id} className="hover:bg-brand-off-white/50">
                      <td className="py-4 px-6 font-bold text-brand-black">{loc.Name}</td>
                      <td className="py-4 px-6 text-brand-gray">{loc.Building_name}</td>
                      <td className="py-4 px-6"><span className="pill-badge-outline">{loc.Floor_level}</span></td>
                      <td className="py-4 px-6 text-brand-gray">{loc.LocationCategory?.Category_name || 'Academic'}</td>
                      <td className="py-4 px-6 font-mono text-[11px] text-brand-gray">{Number(loc.Latitude).toFixed(4)}, {Number(loc.Longitude).toFixed(4)}</td>
                      <td className="py-4 px-6 text-right space-x-2">
                        <button
                          onClick={() => {
                            setEditingLocationId(loc.Location_id);
                            setLocationForm({
                              Name: loc.Name,
                              Building_name: loc.Building_name,
                              Floor_level: loc.Floor_level,
                              Category_id: String(loc.Category_id),
                              Latitude: loc.Latitude,
                              Longitude: loc.Longitude,
                              Details_popup: loc.Details_popup || ''
                            });
                            setShowLocationModal(true);
                          }}
                          className="p-1.5 text-brand-black hover:bg-brand-off-white rounded-lg cursor-pointer"
                          title="Edit location"
                        >
                          <Edit3 size={14} />
                        </button>
                        <button
                          onClick={() => handleDeleteLocation(loc.Location_id)}
                          className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg cursor-pointer"
                          title="Delete location"
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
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
                  <th className="py-3.5 px-6">HOST CLUB</th>
                  <th className="py-3.5 px-6">VENUE</th>
                  <th className="py-3.5 px-6">RSVPS</th>
                  <th className="py-3.5 px-6">APPROVAL / STATUS</th>
                  <th className="py-3.5 px-6 text-right">ACTIONS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-brand-gray-light">
                {events.map((evt) => (
                  <tr key={evt.Event_id} className="hover:bg-brand-off-white/50">
                    <td className="py-4 px-6 font-bold text-brand-black">{evt.Title}</td>
                    <td className="py-4 px-6 text-brand-gray">{evt.Club?.Club_name}</td>
                    <td className="py-4 px-6 text-brand-gray">{evt.CampusLocation?.Name}</td>
                    <td className="py-4 px-6 text-brand-gray">{evt.Current_rsvps} / {evt.Max_capacity}</td>
                    <td className="py-4 px-6 space-x-1">
                      <span className={`pill-badge ${
                        evt.Approval_status === 'Approved' ? 'bg-green-50 text-green-700 border border-green-200' :
                        evt.Approval_status === 'Rejected' ? 'bg-red-50 text-red-700 border border-red-200' :
                        'bg-amber-50 text-amber-700 border border-amber-200'
                      }`}>{evt.Approval_status.toUpperCase()}</span>
                      {evt.Status !== 'Active' && (
                        <span className="pill-badge bg-slate-100 text-slate-700">{evt.Status.toUpperCase()}</span>
                      )}
                    </td>
                    <td className="py-4 px-6 text-right space-x-1.5">
                      {evt.Approval_status !== 'Approved' && (
                        <button onClick={() => handleEventApproval(evt.Event_id, 'Approved')} className="btn-pill-yellow btn-pill-sm">APPROVE</button>
                      )}
                      {evt.Approval_status !== 'Rejected' && (
                        <button onClick={() => handleEventApproval(evt.Event_id, 'Rejected')} className="btn-pill-outline btn-pill-sm">REJECT</button>
                      )}
                      <button onClick={() => handleViewAttendees(evt)} className="btn-pill-black btn-pill-sm">ATTENDEES</button>
                      <button
                        onClick={() => {
                          setEditEventError('');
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
                      {evt.Status !== 'Cancelled' && (
                        <button onClick={() => handleEventScheduleStatus(evt.Event_id, 'Cancelled')} className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg cursor-pointer" title="Cancel event">
                          <XCircle size={14} />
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

      {activeTab === 'payments' && (
        <PaymentOrdersPanel onNotify={setBanner} />
      )}

      {activeTab === 'scanner' && (
        <div className="max-w-2xl mx-auto space-y-6">
          <div className="p-8 rounded-2xl bg-white border border-brand-gray-light shadow-card space-y-6">
            <div>
              <h2 className="heading-display text-2xl text-brand-black flex items-center gap-2 mb-1">
                <Scan size={22} className="text-brand-yellow" /> LIVE TURNSTILE SCANNER
              </h2>
              <p className="text-xs text-brand-gray">Scan HMAC-signed QR passes with your camera or enter a ticket code (<code>CS-...</code>).</p>
            </div>

            <QrCameraScanner elementId="admin-qr-reader" onScan={runScanValue} />

            <form onSubmit={handleRealScan} className="space-y-4">
              <div>
                <label className="label-dbtm">Gate Location</label>
                <select value={gateName} onChange={(e) => setGateName(e.target.value)} className="input-dbtm">
                  <option>SEAS &amp; GICT Turnstile #1</option>
                  <option>University Centre Atrium Gate</option>
                  <option>SAS Auditorium Entrance</option>
                  <option>University Road Main Gate</option>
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
                  <button type="submit" className="btn-pill-yellow cursor-pointer">
                    VERIFY &amp; ADMIT
                  </button>
                </div>
              </div>
            </form>

            {scanResult && (
              <div className={`p-4 rounded-xl border text-xs space-y-2 ${
                scanResult.valid ? 'bg-green-50 border-green-200 text-green-800' : 'bg-red-50 border-red-200 text-red-800'
              }`}>
                <div className="flex items-center gap-2 font-bold">
                  {scanResult.valid ? <CheckCircle2 size={16} /> : <XCircle size={16} />}
                  <span>{scanResult.valid ? 'ADMISSION GRANTED' : 'ADMISSION DENIED'}</span>
                </div>
                {scanResult.valid ? (
                  <div className="text-[11px] space-y-1">
                    <div>Attendee: {scanResult.attendee} ({scanResult.role})</div>
                    <div>Event: {scanResult.event}</div>
                    <div>Gate: {scanResult.gateName} • {scanResult.time}</div>
                  </div>
                ) : (
                  <div className="text-[11px]">{scanResult.error}</div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'logs' && (
        <div className="rounded-2xl overflow-hidden bg-white border border-brand-gray-light shadow-card">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-brand-off-white font-condensed text-[11px] uppercase tracking-widest text-brand-gray border-b border-brand-gray-light">
                <tr>
                  <th className="py-3.5 px-6">GATE</th>
                  <th className="py-3.5 px-6">RESULT</th>
                  <th className="py-3.5 px-6">TICKET / ATTENDEE</th>
                  <th className="py-3.5 px-6">OPERATOR</th>
                  <th className="py-3.5 px-6">TIMESTAMP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-brand-gray-light">
                {auditLogs.length === 0 ? (
                  <tr><td colSpan={5} className="py-8 text-center text-brand-gray">No turnstile audit logs recorded yet.</td></tr>
                ) : auditLogs.map((log) => (
                  <tr key={log.log_id} className="hover:bg-brand-off-white/50">
                    <td className="py-4 px-6 font-bold text-brand-black">{log.gate_name}</td>
                    <td className="py-4 px-6">
                      <span className={`pill-badge ${
                        log.access_result === 'Granted' ? 'bg-green-50 text-green-700 border border-green-200' : 'bg-red-50 text-red-700 border border-red-200'
                      }`}>{log.access_result.toUpperCase()}</span>
                    </td>
                    <td className="py-4 px-6 font-mono text-[11px] text-brand-gray">
                      {log.EventTicket ? `${log.EventTicket.Ticket_code} • ${log.EventTicket.User?.Name}` : 'Unregistered token'}
                    </td>
                    <td className="py-4 px-6 text-brand-gray">{log.Scanner?.Name || 'System'}</td>
                    <td className="py-4 px-6 text-brand-gray">{new Date(log.scanned_at).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'announcements' && (
        <div className="grid lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 p-6 rounded-2xl bg-white border border-brand-gray-light shadow-card space-y-4">
            <h3 className="font-condensed text-xl tracking-wider text-brand-black">POST CAMPUS NOTICE</h3>
            <form onSubmit={handlePostAnnouncement} className="space-y-3">
              <div>
                <label className="label-dbtm">Title</label>
                <input
                  type="text" required value={annForm.Title}
                  onChange={(e) => setAnnForm({ ...annForm, Title: e.target.value })}
                  className="input-dbtm" placeholder="Campus maintenance / policy update"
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
              <button type="submit" className="btn-pill-yellow w-full justify-center">PUBLISH NOTICE</button>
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
                <button onClick={() => handleDeleteAnnouncement(a.Announcement_id)} className="text-red-600 hover:bg-red-50 p-2 rounded-lg h-fit cursor-pointer">
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {showLocationModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-brand-gray-light p-6 sm:p-8 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="pill-badge-yellow mb-2">{editingLocationId ? 'EDIT FACILITY' : 'NEW FACILITY'}</div>
                <h3 className="font-condensed text-xl tracking-wider text-brand-black">
                  {editingLocationId ? 'UPDATE LOCATION' : 'REGISTER LOCATION'}
                </h3>
              </div>
              <button onClick={() => setShowLocationModal(false)} className="text-brand-gray hover:text-brand-black cursor-pointer">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveLocation} className="space-y-3">
              <div>
                <label className="label-dbtm">Venue Name</label>
                <input type="text" required value={locationForm.Name}
                  onChange={(e) => setLocationForm({ ...locationForm, Name: e.target.value })}
                  placeholder="e.g. VentureStudio Innovation Wing" className="input-dbtm" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label-dbtm">Building</label>
                  <input type="text" required value={locationForm.Building_name}
                    onChange={(e) => setLocationForm({ ...locationForm, Building_name: e.target.value })}
                    placeholder="AU Central Campus" className="input-dbtm" />
                </div>
                <div>
                  <label className="label-dbtm">Floor</label>
                  <select value={locationForm.Floor_level}
                    onChange={(e) => setLocationForm({ ...locationForm, Floor_level: e.target.value })}
                    className="input-dbtm">
                    <option>Ground Floor</option>
                    <option>1st Floor</option>
                    <option>2nd Floor</option>
                    <option>3rd Floor</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label-dbtm">Latitude</label>
                  <input type="number" step="0.0001" required value={locationForm.Latitude}
                    onChange={(e) => setLocationForm({ ...locationForm, Latitude: Number(e.target.value) })}
                    className="input-dbtm" />
                </div>
                <div>
                  <label className="label-dbtm">Longitude</label>
                  <input type="number" step="0.0001" required value={locationForm.Longitude}
                    onChange={(e) => setLocationForm({ ...locationForm, Longitude: Number(e.target.value) })}
                    className="input-dbtm" />
                </div>
              </div>
              <div>
                <label className="label-dbtm">Category</label>
                <select value={locationForm.Category_id}
                  onChange={(e) => setLocationForm({ ...locationForm, Category_id: e.target.value })}
                  className="input-dbtm">
                  {categories.map((c) => (
                    <option key={c.Category_id} value={c.Category_id}>{c.Category_name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label-dbtm">Details &amp; Amenities</label>
                <textarea rows={2} value={locationForm.Details_popup}
                  onChange={(e) => setLocationForm({ ...locationForm, Details_popup: e.target.value })}
                  placeholder="e.g. Equipped with 30 workstations..." className="input-dbtm" />
              </div>
              <button type="submit" className="btn-pill-yellow w-full justify-center cursor-pointer mt-2">
                {editingLocationId ? 'SAVE CHANGES' : 'REGISTER LOCATION'}
              </button>
            </form>
          </div>
        </div>
      )}

      {editingEvent && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white border border-brand-gray-light p-6 sm:p-8 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="pill-badge-yellow mb-1">ADMIN EVENT EDIT</div>
                <h3 className="font-condensed text-2xl text-brand-black">EDIT / RESCHEDULE EVENT</h3>
              </div>
              <button onClick={() => setEditingEvent(null)} className="text-brand-gray hover:text-brand-black cursor-pointer">
                <X size={18} />
              </button>
            </div>
            {editEventError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-bold">{editEventError}</div>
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

      {rejectingUser && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-brand-gray-light p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="pill-badge-yellow mb-1">MODERATION</div>
                <h3 className="font-condensed text-xl text-brand-black">REJECT {rejectingUser.Name?.toUpperCase()}</h3>
              </div>
              <button onClick={() => setRejectingUser(null)} className="text-brand-gray hover:text-brand-black cursor-pointer">
                <X size={18} />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const res = await apiFetch(`/api/users/${rejectingUser.User_id}/status`, {
                  method: 'PATCH',
                  body: JSON.stringify({ Status: 'Rejected', rejection_reason: rejectReason.trim() || undefined })
                });
                const data = await res.json();
                setBanner({ type: res.ok ? 'success' : 'error', text: data.message || data.error });
                if (res.ok) {
                  setRejectingUser(null);
                  fetchData();
                }
              }}
              className="space-y-3"
            >
              <div>
                <label className="label-dbtm">Rejection Reason (Emailed to applicant)</label>
                <textarea
                  rows={3}
                  required
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  className="input-dbtm text-xs"
                />
              </div>
              <div className="flex gap-2">
                <button type="submit" className="btn-pill-black flex-1 justify-center cursor-pointer text-xs">
                  CONFIRM REJECTION
                </button>
                <button type="button" onClick={() => setRejectingUser(null)} className="btn-pill-outline px-4 text-xs cursor-pointer">
                  CANCEL
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {attendeesModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white border border-brand-gray-light p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="pill-badge-yellow mb-1">REGISTRATIONS ({attendeesModal.tickets.length})</div>
                <h3 className="font-condensed text-xl text-brand-black">{attendeesModal.event.Title}</h3>
              </div>
              <button onClick={() => setAttendeesModal(null)} className="text-brand-gray hover:text-brand-black cursor-pointer">
                <X size={18} />
              </button>
            </div>
            <div className="max-h-72 overflow-y-auto divide-y divide-brand-gray-light text-xs">
              {attendeesModal.tickets.length === 0 ? (
                <p className="py-6 text-center text-brand-gray">No ticket registrations yet.</p>
              ) : attendeesModal.tickets.map((t) => (
                <div key={t.Ticket_id} className="py-2.5 flex items-center justify-between">
                  <div>
                    <div className="font-bold text-brand-black">{t.User?.Name}</div>
                    <div className="font-mono text-[11px] text-brand-gray">{t.Ticket_code} • {t.User?.Email}</div>
                  </div>
                  <span className={`pill-badge ${t.Checked_in ? 'bg-green-50 text-green-700' : 'bg-slate-100 text-slate-700'}`}>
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

export default AdminDashboard;
