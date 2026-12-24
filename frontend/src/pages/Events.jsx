import React, { useState, useEffect, useCallback } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import {
  Calendar, MapPin, Ticket, Search, Plus, X,
  QrCode, CheckCircle2, LayoutGrid, Table as TableIcon, Trash2, ShieldCheck, ExternalLink
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { campusMedia } from '../assets/campusMedia';
import confetti from 'canvas-confetti';
import { API_BASE, apiFetch } from '../lib/api';

export const Events = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, myTickets, addTicket, refreshTickets } = useAuth();
  const isStudent = user?.role === 'Student';
  const showPassesTab = !user || isStudent;
  const tabParam = searchParams.get('tab');
  const activeTab = showPassesTab && tabParam === 'my-passes' ? 'my-passes' : 'browse';

  const [events, setEvents] = useState([]);
  const [locations, setLocations] = useState([]);
  const [clubs, setClubs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState('grid');
  const [selectedCategory, setSelectedCategory] = useState(searchParams.get('cat') || 'All');
  const [searchQuery, setSearchQuery] = useState(searchParams.get('q') || '');

  const [activeTicketModal, setActiveTicketModal] = useState(null);
  const [rsvpLoading, setRsvpLoading] = useState(false);
  const [feedbackBanner, setFeedbackBanner] = useState(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createError, setCreateError] = useState('');
  const [newEvent, setNewEvent] = useState({
    Title: '',
    Description: '',
    Location_id: '',
    Club_id: '',
    Start_datetime: '',
    End_datetime: '',
    Max_capacity: 100
  });

  const categories = ['All', 'AI & Hackathons', 'Acoustic & Arts', 'Robotics & Hardware', 'Esports & Athletics', 'Career'];

  const fetchData = useCallback(async () => {
    try {
      const [evtRes, locRes, clubRes] = await Promise.all([
        fetch(`${API_BASE}/api/events`),
        fetch(`${API_BASE}/api/locations`),
        fetch(`${API_BASE}/api/clubs`)
      ]);
      if (evtRes.ok) setEvents(await evtRes.json());
      if (locRes.ok) {
        const locs = await locRes.json();
        setLocations(locs);
        if (locs.length > 0) {
          setNewEvent((prev) => ({ ...prev, Location_id: prev.Location_id || String(locs[0].Location_id) }));
        }
      }
      if (clubRes.ok) {
        const clubRows = await clubRes.json();
        setClubs(clubRows);
        if (clubRows.length > 0) {
          setNewEvent((prev) => ({ ...prev, Club_id: prev.Club_id || String(clubRows[0].Club_id) }));
        }
      }
    } catch (err) {
      console.error('Failed to load events:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const getEventImage = (title = '') => {
    const t = title.toLowerCase();
    if (t.includes('hack') || t.includes('ai') || t.includes('code') || t.includes('cloud')) return campusMedia.events.hackathon;
    if (t.includes('robot') || t.includes('drone') || t.includes('hardware')) return campusMedia.events.robotics;
    if (t.includes('music') || t.includes('acoustic') || t.includes('art')) return campusMedia.events.music;
    if (t.includes('game') || t.includes('esport') || t.includes('basketball') || t.includes('tournament')) return campusMedia.events.esports;
    return campusMedia.events.career;
  };

  const getEventBadge = (title = '') => {
    const t = title.toLowerCase();
    if (t.includes('hack') || t.includes('ai')) return 'HACKATHON';
    if (t.includes('robot') || t.includes('drone')) return 'ROBOTICS';
    if (t.includes('music') || t.includes('acoustic') || t.includes('art')) return 'ARTS';
    if (t.includes('game') || t.includes('esport') || t.includes('basketball')) return 'ATHLETICS';
    if (t.includes('career') || t.includes('fair') || t.includes('expo')) return 'CAREER';
    return 'EVENT';
  };

  const handleRSVP = async (event) => {
    if (!user) {
      navigate('/login');
      return;
    }
    if (!isStudent) {
      setFeedbackBanner({ type: 'error', text: `${user.role} accounts enter on staff/host credentials and do not consume student passes.` });
      return;
    }

    setRsvpLoading(true);
    setFeedbackBanner(null);
    try {
      const res = await apiFetch('/api/events/rsvp', {
        method: 'POST',
        body: JSON.stringify({ Event_id: event.Event_id })
      });
      const data = await res.json();
      if (res.ok && data.ticket) {
        addTicket(data.ticket, data.event || event);
        setActiveTicketModal({ ticket: data.ticket, event: data.event || event });
        confetti({ particleCount: 90, spread: 75, origin: { y: 0.6 } });
        fetchData();
        refreshTickets();
      } else {
        setFeedbackBanner({ type: 'error', text: data.error || 'Could not complete RSVP' });
      }
    } catch (err) {
      console.error('RSVP Failed:', err);
      setFeedbackBanner({ type: 'error', text: 'Network error while claiming ticket' });
    } finally {
      setRsvpLoading(false);
    }
  };

  const handleCancelTicket = async (ticketId) => {
    try {
      const res = await apiFetch(`/api/events/tickets/${ticketId}`, { method: 'DELETE' });
      if (res.ok) {
        setFeedbackBanner({ type: 'success', text: 'RSVP cancelled and seat released.' });
        refreshTickets();
        fetchData();
      }
    } catch (err) {
      console.error('Cancel failed:', err);
    }
  };

  const handleCreateEvent = async (e) => {
    e.preventDefault();
    setCreateError('');
    try {
      const res = await apiFetch('/api/events', {
        method: 'POST',
        body: JSON.stringify(newEvent)
      });
      const data = await res.json();
      if (res.ok) {
        setShowCreateModal(false);
        setFeedbackBanner({ type: 'success', text: data.message || 'Event submitted!' });
        setNewEvent({
          Title: '',
          Description: '',
          Location_id: locations[0]?.Location_id ? String(locations[0].Location_id) : '',
          Club_id: clubs[0]?.Club_id ? String(clubs[0].Club_id) : '',
          Start_datetime: '',
          End_datetime: '',
          Max_capacity: 100
        });
        fetchData();
        confetti({ particleCount: 60, spread: 60 });
      } else {
        setCreateError(data.error || 'Failed to publish event');
      }
    } catch (err) {
      console.error('Failed to create event:', err);
      setCreateError('Network error creating event');
    }
  };

  const filteredEvents = events.filter((evt) => {
    const q = searchQuery.toLowerCase();
    const titleLower = (evt.Title || '').toLowerCase();
    const matchesSearch = !searchQuery ||
      titleLower.includes(q) ||
      (evt.Description || '').toLowerCase().includes(q) ||
      (evt.Club?.Club_name || '').toLowerCase().includes(q);

    const matchesCategory = selectedCategory === 'All' ||
      (selectedCategory === 'AI & Hackathons' && (titleLower.includes('ai') || titleLower.includes('hack') || titleLower.includes('cloud'))) ||
      (selectedCategory === 'Acoustic & Arts' && (titleLower.includes('music') || titleLower.includes('art') || titleLower.includes('acoustic'))) ||
      (selectedCategory === 'Robotics & Hardware' && (titleLower.includes('robot') || titleLower.includes('drone') || titleLower.includes('hardware'))) ||
      (selectedCategory === 'Esports & Athletics' && (titleLower.includes('esport') || titleLower.includes('gaming') || titleLower.includes('athletic') || titleLower.includes('basketball'))) ||
      (selectedCategory === 'Career' && (titleLower.includes('career') || titleLower.includes('fair') || titleLower.includes('expo')));

    return matchesSearch && matchesCategory;
  });

  const canHostEvent = ['Admin', 'Club Organizer', 'Faculty/Staff'].includes(user?.role);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center pt-[72px]">
        <div className="text-center">
          <div className="w-12 h-12 rounded-full bg-brand-yellow animate-pulse mx-auto mb-4"></div>
          <p className="font-condensed text-xl tracking-wider text-brand-gray">LOADING EVENTS...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="pt-[72px]">
      <div className="bg-transparent border-b border-brand-gray-light/60">
        <div className="section-container py-10 sm:py-14">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div>
              <div className="pill-badge-yellow mb-3">CAMPUS EVENT REGISTRY</div>
              <h1 className="heading-display text-4xl sm:text-5xl lg:text-6xl text-brand-black mb-2">
                EVENTS &amp; PASSES
              </h1>
              <p className="text-brand-gray text-sm max-w-xl font-medium">
                Discover upcoming hackathons, workshops, and exhibitions at Ahmedabad University. Students can claim verified digital admission passes.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              {showPassesTab && (
                <div className="p-1 rounded-full bg-white/90 backdrop-blur-sm border border-brand-gray-light flex items-center gap-1 text-xs font-bold shadow-sm">
                  <button
                    onClick={() => setSearchParams({})}
                    className={`px-5 py-2 rounded-full transition-all cursor-pointer font-condensed tracking-wider text-sm ${
                      activeTab === 'browse' ? 'bg-brand-black text-white' : 'text-brand-gray hover:text-brand-black'
                    }`}
                  >
                    BROWSE
                  </button>
                  <button
                    onClick={() => setSearchParams({ tab: 'my-passes' })}
                    className={`px-5 py-2 rounded-full flex items-center gap-1.5 transition-all cursor-pointer font-condensed tracking-wider text-sm ${
                      activeTab === 'my-passes' ? 'bg-brand-black text-white' : 'text-brand-gray hover:text-brand-black'
                    }`}
                  >
                    <Ticket size={13} />
                    MY PASSES
                    {myTickets.length > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-brand-yellow text-brand-black font-bold">
                        {myTickets.length}
                      </span>
                    )}
                  </button>
                </div>
              )}

              {canHostEvent && (
                <button
                  onClick={() => {
                    setCreateError('');
                    setShowCreateModal(true);
                  }}
                  className="btn-pill-yellow btn-pill-sm cursor-pointer"
                >
                  <Plus size={14} /> HOST EVENT
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="section-container py-10 space-y-8">
        {feedbackBanner && (
          <div className={`p-3.5 rounded-2xl border text-xs font-bold flex items-center justify-between ${
            feedbackBanner.type === 'error'
              ? 'bg-red-50 border-red-200 text-red-700'
              : 'bg-emerald-50 border-emerald-200 text-emerald-700'
          }`}>
            <span>{feedbackBanner.text}</span>
            <button onClick={() => setFeedbackBanner(null)} className="cursor-pointer"><X size={14} /></button>
          </div>
        )}

        {activeTab === 'browse' && (
          <div className="space-y-8">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
                {categories.map((cat) => (
                  <button
                    key={cat}
                    onClick={() => setSelectedCategory(cat)}
                    className={`px-4 py-2 rounded-full whitespace-nowrap font-condensed tracking-wider text-sm transition-all cursor-pointer ${
                      selectedCategory === cat
                        ? 'bg-brand-black text-white'
                        : 'bg-white text-brand-gray border border-brand-gray-light hover:border-brand-black hover:text-brand-black'
                    }`}
                  >
                    {cat.toUpperCase()}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-3">
                <div className="relative w-full sm:w-64">
                  <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-brand-gray" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search events..."
                    className="input-dbtm pl-9 pr-4 py-2.5 text-xs rounded-full"
                  />
                </div>
                <div className="p-1 rounded-full bg-brand-off-white border border-brand-gray-light flex items-center gap-1">
                  <button
                    onClick={() => setViewMode('grid')}
                    className={`p-1.5 rounded-full transition-colors cursor-pointer ${viewMode === 'grid' ? 'bg-brand-black text-white' : 'text-brand-gray'}`}
                  >
                    <LayoutGrid size={14} />
                  </button>
                  <button
                    onClick={() => setViewMode('table')}
                    className={`p-1.5 rounded-full transition-colors cursor-pointer ${viewMode === 'table' ? 'bg-brand-black text-white' : 'text-brand-gray'}`}
                  >
                    <TableIcon size={14} />
                  </button>
                </div>
              </div>
            </div>

            {viewMode === 'grid' ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredEvents.map((evt) => {
                  const claimedTicket = myTickets.find((t) => t.Event_id === evt.Event_id);
                  const percent = Math.min(100, Math.round(((evt.Current_rsvps || 0) / (evt.Max_capacity || 100)) * 100));

                  return (
                    <div key={evt.Event_id} className="card-dbtm flex flex-col justify-between">
                      <div className="relative h-52 overflow-hidden">
                        <img
                          src={getEventImage(evt.Title)}
                          alt={evt.Title}
                          className="w-full h-full object-cover transition-transform duration-500 hover:scale-105"
                        />
                        <div className="absolute top-3 left-3 flex gap-1.5">
                          <span className="pill-badge-black">{getEventBadge(evt.Title)}</span>
                          {evt.Status === 'Rescheduled' && (
                            <span className="pill-badge-yellow">RESCHEDULED</span>
                          )}
                        </div>
                        <div className="absolute bottom-3 right-3">
                          <span className="pill-badge bg-white/90 backdrop-blur-sm text-brand-black font-bold">
                            {percent}% FULL
                          </span>
                        </div>
                      </div>

                      <div className="p-5 space-y-4 flex-1 flex flex-col justify-between">
                        <div className="space-y-2">
                          <div className="text-[11px] font-bold text-brand-gray uppercase tracking-wider">
                            {evt.Club?.Club_name || 'Campus Student Guild'}
                          </div>
                          <h3 className="font-condensed text-xl tracking-wider text-brand-black">
                            {(evt.Title || '').toUpperCase()}
                          </h3>
                          <p className="text-brand-gray text-xs line-clamp-2">{evt.Description}</p>
                          <div className="space-y-1 text-xs text-brand-gray">
                            <div className="flex items-center gap-2">
                              <Calendar size={12} className="text-brand-yellow" />
                              <span>{new Date(evt.Start_datetime).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <MapPin size={12} className="text-brand-yellow" />
                              <span>{evt.CampusLocation?.Name || 'Campus Venue'} ({evt.CampusLocation?.Building_name})</span>
                            </div>
                          </div>
                        </div>

                        <div className="space-y-3 pt-3 border-t border-brand-gray-light">
                          <div className="flex justify-between text-[11px] font-bold text-brand-gray uppercase tracking-wider">
                            <span>Capacity</span>
                            <span>{evt.Current_rsvps || 0} / {evt.Max_capacity}</span>
                          </div>
                          <div className="w-full h-1.5 rounded-full bg-brand-off-white overflow-hidden">
                            <div className="h-full rounded-full bg-brand-yellow transition-all duration-500" style={{ width: `${percent}%` }} />
                          </div>

                          {user && !isStudent ? (
                            <div className="w-full py-2.5 rounded-full bg-brand-off-white border border-brand-gray-light text-brand-gray-dark text-xs font-bold flex items-center justify-center gap-1.5">
                              <ShieldCheck size={14} className="text-amber-500" /> STAFF / HOST ACCESS (NO PASS NEEDED)
                            </div>
                          ) : claimedTicket ? (
                            <button
                              onClick={() => setActiveTicketModal({ ticket: claimedTicket, event: evt })}
                              className="w-full py-2.5 rounded-full bg-green-50 border border-green-200 text-green-700 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer hover:bg-green-100 transition-colors"
                            >
                              <CheckCircle2 size={14} /> {claimedTicket.RSVP_status === 'Waitlisted' ? 'WAITLISTED • VIEW PASS' : 'PASS CLAIMED • VIEW QR'}
                            </button>
                          ) : (
                            <button
                              onClick={() => handleRSVP(evt)}
                              disabled={rsvpLoading}
                              className="btn-pill-black w-full justify-center cursor-pointer text-xs"
                            >
                              <Ticket size={14} /> {!user ? 'SIGN IN TO RSVP' : (evt.Current_rsvps || 0) >= evt.Max_capacity ? 'JOIN WAITLIST' : '1-CLICK RSVP'}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-2xl overflow-hidden bg-white border border-brand-gray-light shadow-card">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-brand-off-white text-[10px] font-condensed uppercase tracking-widest text-brand-gray border-b border-brand-gray-light">
                      <tr>
                        <th className="py-3.5 px-6">EVENT &amp; CLUB</th>
                        <th className="py-3.5 px-6">VENUE</th>
                        <th className="py-3.5 px-6">SCHEDULE</th>
                        <th className="py-3.5 px-6">ATTENDANCE</th>
                        <th className="py-3.5 px-6 text-right">ACTION</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-brand-gray-light">
                      {filteredEvents.map((evt) => {
                        const claimedTicket = myTickets.find((t) => t.Event_id === evt.Event_id);
                        return (
                          <tr key={evt.Event_id} className="hover:bg-brand-off-white/50">
                            <td className="py-4 px-6">
                              <div className="font-bold text-brand-black">{evt.Title}</div>
                              <div className="text-[11px] text-brand-gray">{evt.Club?.Club_name}</div>
                            </td>
                            <td className="py-4 px-6 text-brand-gray">{evt.CampusLocation?.Name}</td>
                            <td className="py-4 px-6 text-brand-gray">{new Date(evt.Start_datetime).toLocaleDateString()}</td>
                            <td className="py-4 px-6 text-brand-gray">{evt.Current_rsvps || 0} / {evt.Max_capacity}</td>
                            <td className="py-4 px-6 text-right">
                              {user && !isStudent ? (
                                <span className="pill-badge-outline text-[10px]">STAFF ACCESS</span>
                              ) : claimedTicket ? (
                                <button
                                  onClick={() => setActiveTicketModal({ ticket: claimedTicket, event: evt })}
                                  className="pill-badge bg-green-50 text-green-700 border border-green-200 cursor-pointer"
                                >
                                  VIEW QR
                                </button>
                              ) : (
                                <button
                                  onClick={() => handleRSVP(evt)}
                                  className="btn-pill-black btn-pill-sm cursor-pointer"
                                >
                                  {user ? 'RSVP' : 'SIGN IN'}
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'my-passes' && (
          <div className="space-y-6">
            <h2 className="font-condensed text-2xl tracking-wider text-brand-black">
              DIGITAL PASSES ({myTickets.length})
            </h2>

            {!user ? (
              <div className="p-14 text-center rounded-2xl bg-white border border-brand-gray-light shadow-card space-y-4">
                <h3 className="font-condensed text-xl tracking-wider text-brand-black">SIGN IN TO VIEW YOUR PASSES</h3>
                <p className="text-sm text-brand-gray max-w-sm mx-auto">
                  Student digital QR admission tickets are synced securely with your CampusSync account.
                </p>
                <button onClick={() => navigate('/login')} className="btn-pill-yellow cursor-pointer">
                  SIGN IN
                </button>
              </div>
            ) : myTickets.length === 0 ? (
              <div className="p-16 text-center rounded-2xl bg-white/85 backdrop-blur-sm border border-brand-gray-light shadow-card space-y-4">
                <div className="w-14 h-14 mx-auto rounded-full bg-brand-yellow flex items-center justify-center">
                  <Ticket size={24} className="text-brand-black" />
                </div>
                <h3 className="font-condensed text-xl tracking-wider text-brand-black">NO PASSES YET</h3>
                <p className="text-sm text-brand-gray max-w-sm mx-auto">
                  Browse events and click 1-Click RSVP to claim a digital admission pass with a verified QR code.
                </p>
                <button
                  onClick={() => setSearchParams({})}
                  className="btn-pill-black cursor-pointer"
                >
                  BROWSE EVENTS
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {myTickets.map((t, idx) => (
                  <div
                    key={t.Ticket_code || idx}
                    className="rounded-2xl p-6 bg-brand-black text-white border border-white/10 shadow-xl space-y-4 flex flex-col justify-between"
                  >
                    <div className="flex items-center justify-between border-b border-white/10 pb-3">
                      <span className="text-[10px] uppercase font-mono tracking-widest text-white/50">
                        {t.Ticket_code}
                      </span>
                      <span className={`pill-badge ${t.Checked_in ? 'bg-emerald-400 text-brand-black' : t.RSVP_status === 'Waitlisted' ? 'bg-amber-300 text-brand-black' : 'bg-brand-yellow text-brand-black'}`}>
                        {t.Checked_in ? 'CHECKED IN' : (t.RSVP_status || 'CONFIRMED').toUpperCase()}
                      </span>
                    </div>
                    <div className="space-y-1">
                      <h3 className="font-condensed text-lg tracking-wider text-white">
                        {(t.event?.Title || t.Event?.Title || 'CAMPUS EVENT').toUpperCase()}
                      </h3>
                      <div className="text-xs text-white/50">
                        {user?.name} • {user?.role}
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={() => setActiveTicketModal({ ticket: t, event: t.event || t.Event })}
                        className="btn-pill-yellow flex-1 justify-center cursor-pointer text-xs"
                      >
                        <QrCode size={14} /> VIEW QR PASS
                      </button>
                      {!t.Checked_in && t.Ticket_id && (
                        <button
                          onClick={() => handleCancelTicket(t.Ticket_id)}
                          title="Cancel RSVP"
                          className="p-2.5 rounded-full bg-white/10 hover:bg-red-500/80 text-white transition-colors cursor-pointer"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {activeTicketModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl bg-brand-black text-white border border-white/15 p-6 shadow-2xl space-y-4 relative">
            <button
              onClick={() => setActiveTicketModal(null)}
              className="absolute top-4 right-4 text-white/40 hover:text-white cursor-pointer"
            >
              <X size={18} />
            </button>

            <div className="text-center space-y-1">
              <div className="pill-badge-yellow mx-auto mb-2">
                {activeTicketModal.ticket?.RSVP_status === 'Waitlisted' ? 'WAITLIST TOKEN' : 'ADMISSION TOKEN'}
              </div>
              <h3 className="font-condensed text-xl tracking-wider text-white">
                {(activeTicketModal.event?.Title || 'CAMPUS EVENT').toUpperCase()}
              </h3>
            </div>

            <div className="p-5 rounded-xl bg-white text-brand-black flex flex-col items-center justify-center space-y-2">
              {activeTicketModal.ticket?.QR_payload?.startsWith('data:image') ? (
                <img
                  src={activeTicketModal.ticket.QR_payload}
                  alt={activeTicketModal.ticket.Ticket_code}
                  className="w-48 h-48 object-contain"
                />
              ) : (
                <QrCode size={160} className="text-brand-black" />
              )}
              <div className="text-xs font-mono font-bold tracking-wider">
                {activeTicketModal.ticket?.Ticket_code}
              </div>
            </div>

            <div className="space-y-1 text-center text-xs text-white/60">
              <div className="font-bold text-white">{user?.name} • {user?.role}</div>
              <div className="font-mono text-white/50">{user?.email}</div>
              <div className="text-brand-yellow pt-1 flex items-center justify-center gap-1 font-bold">
                <CheckCircle2 size={12} />
                {activeTicketModal.ticket?.Checked_in ? 'SCANNED AT TURNSTILE GATE' : 'VERIFIED BY TURNSTILE ENGINE'}
              </div>
            </div>

            <div className="flex gap-2">
              <Link
                to={`/verify?code=${encodeURIComponent(activeTicketModal.ticket?.Ticket_code || '')}`}
                onClick={() => setActiveTicketModal(null)}
                className="flex-1 py-2.5 rounded-full bg-brand-yellow text-brand-black text-xs font-bold flex items-center justify-center gap-1.5"
              >
                <ExternalLink size={12} /> VERIFY PAGE
              </Link>
              <button
                onClick={() => setActiveTicketModal(null)}
                className="flex-1 py-2.5 rounded-full bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition-all cursor-pointer"
              >
                CLOSE
              </button>
            </div>
          </div>
        </div>
      )}

      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white border border-brand-gray-light p-6 sm:p-8 shadow-2xl space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <div className="pill-badge-yellow mb-2">NEW EVENT</div>
                <h3 className="font-condensed text-2xl tracking-wider text-brand-black">PUBLISH EVENT</h3>
              </div>
              <button onClick={() => setShowCreateModal(false)} className="text-brand-gray hover:text-brand-black cursor-pointer">
                <X size={20} />
              </button>
            </div>

            {createError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-bold">
                {createError}
              </div>
            )}

            <form onSubmit={handleCreateEvent} className="space-y-4">
              <div>
                <label className="label-dbtm">Event Title</label>
                <input
                  type="text" required value={newEvent.Title}
                  onChange={(e) => setNewEvent({ ...newEvent, Title: e.target.value })}
                  placeholder="e.g. Autonomous Robotics Hackathon 2026"
                  className="input-dbtm"
                />
              </div>
              <div>
                <label className="label-dbtm">Hosting Club</label>
                <select
                  value={newEvent.Club_id}
                  onChange={(e) => setNewEvent({ ...newEvent, Club_id: e.target.value })}
                  className="input-dbtm"
                >
                  {clubs.map((c) => (
                    <option key={c.Club_id} value={c.Club_id}>{c.Club_name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label-dbtm">Description</label>
                <textarea
                  required rows={3} value={newEvent.Description}
                  onChange={(e) => setNewEvent({ ...newEvent, Description: e.target.value })}
                  placeholder="Event details, schedule, and requirements..."
                  className="input-dbtm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label-dbtm">Campus Venue</label>
                  <select
                    value={newEvent.Location_id}
                    onChange={(e) => setNewEvent({ ...newEvent, Location_id: e.target.value })}
                    className="input-dbtm"
                  >
                    {locations.map((loc) => (
                      <option key={loc.Location_id} value={loc.Location_id}>{loc.Name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="label-dbtm">Capacity</label>
                  <input
                    type="number" min="10" max="1000" value={newEvent.Max_capacity}
                    onChange={(e) => setNewEvent({ ...newEvent, Max_capacity: Number(e.target.value) })}
                    className="input-dbtm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label-dbtm">Start Date &amp; Time</label>
                  <input
                    type="datetime-local" required value={newEvent.Start_datetime}
                    onChange={(e) => setNewEvent({ ...newEvent, Start_datetime: e.target.value })}
                    className="input-dbtm"
                  />
                </div>
                <div>
                  <label className="label-dbtm">End Date &amp; Time</label>
                  <input
                    type="datetime-local" required value={newEvent.End_datetime}
                    onChange={(e) => setNewEvent({ ...newEvent, End_datetime: e.target.value })}
                    className="input-dbtm"
                  />
                </div>
              </div>
              <button type="submit" className="btn-pill-yellow w-full justify-center cursor-pointer">
                {user?.role === 'Club Organizer' ? 'SUBMIT FOR APPROVAL' : 'PUBLISH TO CAMPUS REGISTRY'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default Events;
