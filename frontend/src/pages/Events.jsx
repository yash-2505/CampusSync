import React, { useState, useEffect, useCallback } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import {
  Calendar,
  MapPin,
  Ticket,
  Search,
  Plus,
  X,
  QrCode,
  CheckCircle2,
  LayoutGrid,
  Table as TableIcon,
  Trash2,
  ShieldCheck,
  ExternalLink,
  IndianRupee,
  Clock,
  Copy,
  CreditCard,
  Smartphone
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { useAuth } from '../context/AuthContext';
import { campusMedia } from '../assets/campusMedia';
import { API_BASE, apiFetch } from '../lib/api';

const CAMPUS_STAFF_ROLES = ['Admin', 'Faculty/Staff', 'Club Organizer'];

function formatInr(paise = 0) {
  return `₹${(Number(paise || 0) / 100).toFixed(paise % 100 === 0 ? 0 : 2)}`;
}

function loadRazorpayCheckoutScript() {
  return new Promise((resolve) => {
    if (window.Razorpay) return resolve(true);
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

function HoldCountdown({ expiresAt }) {
  const [remaining, setRemaining] = useState(() =>
    expiresAt ? Math.max(0, new Date(expiresAt).getTime() - Date.now()) : 0
  );

  useEffect(() => {
    if (!expiresAt) return;
    const tick = () => setRemaining(Math.max(0, new Date(expiresAt).getTime() - Date.now()));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [expiresAt]);

  if (!expiresAt) return null;
  const mins = Math.floor(remaining / 60000);
  const secs = Math.floor((remaining % 60000) / 1000);
  const expired = remaining === 0;

  return (
    <span className={`inline-flex items-center gap-1 font-mono text-[11px] font-bold px-2.5 py-0.5 rounded-full ${expired ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-800'}`}>
      <Clock size={11} />
      {expired ? 'HOLD EXPIRED' : `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')} left`}
    </span>
  );
}

export const Events = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, myTickets, addTicket, refreshTickets } = useAuth();
  const isStaffUser = Boolean(user && CAMPUS_STAFF_ROLES.includes(user.role));
  const showPassesTab = !isStaffUser || myTickets.length > 0;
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
  const [checkoutModal, setCheckoutModal] = useState(null);
  const [utrInput, setUtrInput] = useState('');
  const [payerVpaInput, setPayerVpaInput] = useState('');
  const [checkoutError, setCheckoutError] = useState('');
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const [copiedVpa, setCopiedVpa] = useState(false);

  const [rsvpLoading, setRsvpLoading] = useState(false);
  const [feedbackBanner, setFeedbackBanner] = useState(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createError, setCreateError] = useState('');
  const [nowTs, setNowTs] = useState(() => Date.now());
  const minEndLocal = new Date(nowTs - new Date(nowTs).getTimezoneOffset() * 60000).toISOString().slice(0, 16);

  useEffect(() => {
    const timer = setInterval(() => setNowTs(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const [newEvent, setNewEvent] = useState({
    Title: '',
    Description: '',
    Location_id: '',
    Club_id: '',
    Start_datetime: '',
    End_datetime: '',
    Max_capacity: 100,
    payment_mode: 'FREE',
    ticket_price_inr: '',
    upi_vpa: '',
    upi_payee_name: 'CampusSync Events',
    upi_is_merchant: false,
    refund_policy: ''
  });

  const categories = ['All', 'AI & Hackathons', 'Acoustic & Arts', 'Robotics & Hardware', 'Esports & Athletics', 'Career'];

  const fetchData = useCallback(async () => {
    try {
      const [evtRes, locRes, clubRes] = await Promise.all([
        apiFetch('/api/events'),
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
        const preferredClubs =
          user?.role === 'Club Organizer'
            ? clubRows.filter((c) => c.Lead_user_id === user.id)
            : clubRows;
        if (preferredClubs.length > 0) {
          setNewEvent((prev) => ({ ...prev, Club_id: prev.Club_id || String(preferredClubs[0].Club_id) }));
        } else if (clubRows.length > 0) {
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
  }, [fetchData, user?.id, user?.role]);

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

  const openCheckoutForOrder = async (orderId) => {
    setCheckoutError('');
    setUtrInput('');
    setPayerVpaInput('');
    const res = await apiFetch(`/api/payments/orders/${orderId}/checkout`);
    const data = await res.json();
    if (res.ok) {
      setCheckoutModal(data);
    } else {
      setFeedbackBanner({ type: 'error', text: data.error || 'Could not reopen checkout' });
    }
  };

  const handleBookEvent = async (event) => {
    if (!user) {
      navigate(`/login?redirect=${encodeURIComponent('/events')}`, { state: { from: '/events' } });
      return;
    }

    setRsvpLoading(true);
    setFeedbackBanner(null);
    setCheckoutError('');
    try {
      const res = await apiFetch('/api/events/book', {
        method: 'POST',
        body: JSON.stringify({ Event_id: event.Event_id })
      });
      const data = await res.json();

      if (res.ok && data.requiresPayment && data.order) {
        setUtrInput('');
        setPayerVpaInput('');
        setCheckoutModal(data);
        fetchData();
        refreshTickets();
      } else if (res.ok && data.ticket) {
        addTicket(data.ticket, data.event || event);
        setActiveTicketModal({ ticket: data.ticket, event: data.event || event });
        confetti({ particleCount: 90, spread: 75, origin: { y: 0.6 } });
        fetchData();
        refreshTickets();
      } else {
        setFeedbackBanner({ type: 'error', text: data.error || 'Could not complete booking' });
      }
    } catch {
      setFeedbackBanner({ type: 'error', text: 'Network error while booking ticket' });
    } finally {
      setRsvpLoading(false);
    }
  };

  const handleRazorpayPay = async () => {
    if (!checkoutModal?.razorpayConfigured || !checkoutModal?.razorpayKeyId) {
      setCheckoutError('Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET (Test Mode) in backend/.env to launch Razorpay Checkout.');
      return;
    }
    setCheckoutBusy(true);
    setCheckoutError('');
    const loaded = await loadRazorpayCheckoutScript();
    if (!loaded) {
      setCheckoutBusy(false);
      setCheckoutError('Could not load Razorpay Checkout script. Check your internet connection.');
      return;
    }

    const rzp = new window.Razorpay({
      key: checkoutModal.razorpayKeyId,
      amount: checkoutModal.order.amount_paise,
      currency: 'INR',
      name: 'CampusSync',
      description: checkoutModal.event?.Title || 'Event Pass',
      order_id: checkoutModal.razorpayOrderId || checkoutModal.order.provider_order_id,
      prefill: {
        name: user?.name || '',
        email: user?.email || '',
        contact: user?.phone || ''
      },
      theme: { color: '#0A0A0A' },
      handler: async (response) => {
        try {
          const verifyRes = await apiFetch('/api/payments/razorpay/verify', {
            method: 'POST',
            body: JSON.stringify({
              order_id: checkoutModal.order.order_id,
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature
            })
          });
          const verifyData = await verifyRes.json();
          if (verifyRes.ok && verifyData.ticket) {
            setCheckoutModal(null);
            addTicket(verifyData.ticket, verifyData.event || checkoutModal.event);
            setActiveTicketModal({ ticket: verifyData.ticket, event: verifyData.event || checkoutModal.event });
            confetti({ particleCount: 100, spread: 80, origin: { y: 0.6 } });
            fetchData();
            refreshTickets();
          } else {
            setCheckoutError(verifyData.error || 'Payment verification failed');
          }
        } catch {
          setCheckoutError('Network error verifying payment');
        } finally {
          setCheckoutBusy(false);
        }
      },
      modal: {
        ondismiss: () => setCheckoutBusy(false)
      }
    });
    rzp.open();
  };

  const handleSubmitUtr = async (e) => {
    e.preventDefault();
    if (!checkoutModal?.order?.order_id) return;
    setCheckoutBusy(true);
    setCheckoutError('');
    try {
      const res = await apiFetch('/api/payments/upi/submit-utr', {
        method: 'POST',
        body: JSON.stringify({
          order_id: checkoutModal.order.order_id,
          utr_reference: utrInput.trim(),
          payer_vpa: payerVpaInput.trim()
        })
      });
      const data = await res.json();
      if (res.ok) {
        setCheckoutModal(null);
        setFeedbackBanner({ type: 'success', text: data.message });
        fetchData();
        refreshTickets();
      } else {
        setCheckoutError(data.error || 'Could not submit UTR');
      }
    } catch {
      setCheckoutError('Network error submitting UTR');
    } finally {
      setCheckoutBusy(false);
    }
  };

  const handleCancelTicket = async (ticketId) => {
    try {
      const res = await apiFetch(`/api/events/tickets/${ticketId}`, { method: 'DELETE' });
      const data = await res.json();
      if (res.ok) {
        setFeedbackBanner({ type: 'success', text: data.message || 'Ticket cancelled and seat released.' });
        refreshTickets();
        fetchData();
      } else {
        setFeedbackBanner({ type: 'error', text: data.error || 'Could not cancel ticket' });
      }
    } catch {
      setFeedbackBanner({ type: 'error', text: 'Network error cancelling ticket' });
    }
  };

  const handleCreateEvent = async (e) => {
    e.preventDefault();
    setCreateError('');
    if (newEvent.End_datetime && new Date(newEvent.End_datetime) <= new Date()) {
      setCreateError('End date & time must be in the future.');
      return;
    }
    try {
      const payload = {
        ...newEvent,
        is_paid: newEvent.payment_mode !== 'FREE',
        ticket_price_inr: newEvent.payment_mode === 'FREE' ? 0 : Number(newEvent.ticket_price_inr || 0)
      };
      const res = await apiFetch('/api/events', {
        method: 'POST',
        body: JSON.stringify(payload)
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
          Max_capacity: 100,
          payment_mode: 'FREE',
          ticket_price_inr: '',
          upi_vpa: '',
          upi_payee_name: 'CampusSync Events',
          upi_is_merchant: false,
          refund_policy: ''
        });
        fetchData();
        confetti({ particleCount: 60, spread: 60 });
      } else {
        setCreateError(data.error || 'Failed to publish event');
      }
    } catch {
      setCreateError('Network error creating event');
    }
  };

  const filteredEvents = events.filter((evt) => {
    const q = searchQuery.toLowerCase();
    const titleLower = (evt.Title || '').toLowerCase();
    const haystack = `${evt.Title || ''} ${evt.Description || ''} ${evt.Club?.Club_name || ''}`.toLowerCase();
    const matchesSearch =
      !searchQuery ||
      haystack.includes(q);

    const matchesCategory =
      selectedCategory === 'All' ||
      (selectedCategory === 'AI & Hackathons' && (haystack.includes('ai') || haystack.includes('hack') || haystack.includes('cloud') || haystack.includes('kubernetes'))) ||
      (selectedCategory === 'Acoustic & Arts' && (haystack.includes('music') || haystack.includes('art') || haystack.includes('acoustic'))) ||
      (selectedCategory === 'Robotics & Hardware' && (haystack.includes('robot') || haystack.includes('drone') || haystack.includes('hardware'))) ||
      (selectedCategory === 'Esports & Athletics' && (haystack.includes('esport') || haystack.includes('gaming') || haystack.includes('athletic') || haystack.includes('basketball'))) ||
      (selectedCategory === 'Career' && (haystack.includes('career') || haystack.includes('fair') || haystack.includes('expo') || titleLower.includes('resume')));

    return matchesSearch && matchesCategory;
  });

  const canHostEvent = ['Admin', 'Club Organizer', 'Faculty/Staff'].includes(user?.role);
  const hostableClubs = user?.role === 'Club Organizer'
    ? clubs.filter((c) => c.Lead_user_id === user.id)
    : clubs;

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
                Book free RSVP passes or paid tickets (Students &amp; Visitors) with cryptographically signed QR codes. Campus staff enjoy open entry without passes.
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
          <div
            role="alert"
            className={`fixed bottom-5 right-5 z-[60] max-w-sm p-4 rounded-2xl border shadow-2xl text-xs font-bold flex items-center justify-between gap-3 ${
              feedbackBanner.type === 'error'
                ? 'bg-red-50 border-red-300 text-red-800'
                : 'bg-emerald-50 border-emerald-300 text-emerald-800'
            }`}
          >
            <span>{feedbackBanner.text}</span>
            <button onClick={() => setFeedbackBanner(null)} aria-label="Dismiss notification" className="cursor-pointer shrink-0"><X size={14} /></button>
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
                  const claimedTicket = myTickets.find((t) => t.Event_id === evt.Event_id && t.RSVP_status !== 'Refunded');
                  const isPaid = Boolean(evt.is_paid) && evt.payment_mode !== 'FREE' && Number(evt.ticket_price_paise) > 0;
                  const showAsPaid = isPaid && !isStaffUser;
                  const percent = Math.min(100, Math.round(((evt.Current_rsvps || 0) / (evt.Max_capacity || 100)) * 100));
                  const isFull = (evt.Current_rsvps || 0) >= evt.Max_capacity;
                  const isEnded = new Date(evt.End_datetime).getTime() <= nowTs;

                  return (
                    <div key={evt.Event_id} className="card-dbtm flex flex-col justify-between">
                      <div className="relative h-52 overflow-hidden">
                        <img
                          src={getEventImage(evt.Title)}
                          alt={evt.Title}
                          className="w-full h-full object-cover transition-transform duration-500 hover:scale-105"
                        />
                        <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
                          <span className="pill-badge-black">{getEventBadge(evt.Title)}</span>
                          <span className={`pill-badge font-bold ${
                            isStaffUser
                              ? 'bg-emerald-500 text-white'
                              : showAsPaid
                                ? 'bg-brand-yellow text-brand-black'
                                : 'bg-emerald-500 text-white'
                          }`}>
                            {isStaffUser ? 'OPEN TO STAFF' : showAsPaid ? formatInr(evt.ticket_price_paise) : 'FREE PASS'}
                          </span>
                          {evt.Status === 'Rescheduled' && <span className="pill-badge-yellow">RESCHEDULED</span>}
                        </div>
                        <div className="absolute bottom-3 right-3">
                          <span className="pill-badge bg-white/90 backdrop-blur-sm text-brand-black font-bold">
                            {percent}% FULL
                          </span>
                        </div>
                      </div>

                      <div className="p-5 space-y-4 flex-1 flex flex-col justify-between">
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-brand-gray uppercase tracking-wider">
                            <span className="truncate">{evt.Club?.Club_name || 'Campus Student Guild'}</span>
                            {showAsPaid ? (
                              <span className="text-[10px] text-amber-700 shrink-0">
                                {evt.payment_mode === 'RAZORPAY_TEST' ? 'Razorpay Test' : 'Direct UPI'}
                              </span>
                            ) : isStaffUser ? (
                              <span className="text-[10px] text-emerald-700 shrink-0">Campus Staff</span>
                            ) : null}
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
                            <Link
                              to={evt.CampusLocation?.Location_id ? `/map?to=${evt.CampusLocation.Location_id}` : '/map'}
                              className="flex items-center gap-2 hover:text-brand-black transition-colors"
                            >
                              <MapPin size={12} className="text-brand-yellow shrink-0" />
                              <span className="underline decoration-dotted">{evt.CampusLocation?.Name || 'Campus Venue'} ({evt.CampusLocation?.Building_name})</span>
                            </Link>
                          </div>
                        </div>

                        <div className="space-y-3 pt-3 border-t border-brand-gray-light">
                          <div className="flex justify-between text-[11px] font-bold text-brand-gray uppercase tracking-wider">
                            <span>Student / Visitor Passes</span>
                            <span>{evt.Current_rsvps || 0} / {evt.Max_capacity}</span>
                          </div>
                          <div className="w-full h-1.5 rounded-full bg-brand-off-white overflow-hidden">
                            <div className="h-full rounded-full bg-brand-yellow transition-all duration-500" style={{ width: `${percent}%` }} />
                          </div>

                          {claimedTicket?.RSVP_status === 'PendingPayment' ? (
                            <button
                              onClick={() => openCheckoutForOrder(claimedTicket.order_id || claimedTicket.PaymentOrder?.order_id)}
                              className="btn-pill-yellow w-full justify-center cursor-pointer text-xs"
                            >
                              <Clock size={14} /> {claimedTicket.PaymentOrder?.status === 'PendingVerification' ? 'AWAITING UTR VERIFICATION' : 'COMPLETE PAYMENT'}
                            </button>
                          ) : claimedTicket ? (
                            <button
                              onClick={() => setActiveTicketModal({ ticket: claimedTicket, event: evt })}
                              className="w-full py-2.5 rounded-full bg-green-50 border border-green-200 text-green-700 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer hover:bg-green-100 transition-colors"
                            >
                              <CheckCircle2 size={14} /> {claimedTicket.RSVP_status === 'Waitlisted' ? 'WAITLISTED • VIEW PASS' : 'PASS CONFIRMED • VIEW QR'}
                            </button>
                          ) : isEnded ? (
                            <div className="w-full py-2.5 rounded-full bg-slate-100 border border-slate-200 text-slate-500 text-xs font-bold flex items-center justify-center gap-1.5">
                              <Clock size={14} /> EVENT ENDED
                            </div>
                          ) : isStaffUser ? (
                            <div className="w-full py-2.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center justify-center gap-1.5">
                              <ShieldCheck size={14} /> CAMPUS STAFF • NO PASS NEEDED
                            </div>
                          ) : (
                            <button
                              onClick={() => handleBookEvent(evt)}
                              disabled={rsvpLoading || (isPaid && isFull)}
                              className={`${showAsPaid ? 'btn-pill-yellow' : 'btn-pill-black'} w-full justify-center cursor-pointer text-xs disabled:opacity-50`}
                            >
                              {showAsPaid ? <IndianRupee size={14} /> : <Ticket size={14} />}
                              {!user
                                ? 'SIGN IN FOR PASS'
                                : isPaid && isFull
                                  ? 'SOLD OUT'
                                  : showAsPaid
                                    ? `PAY ${formatInr(evt.ticket_price_paise)} & BOOK`
                                    : isFull
                                      ? 'JOIN WAITLIST'
                                      : 'CLAIM FREE PASS'}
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
                        <th className="py-3.5 px-6">PRICE</th>
                        <th className="py-3.5 px-6">VENUE</th>
                        <th className="py-3.5 px-6">ATTENDANCE</th>
                        <th className="py-3.5 px-6 text-right">ACTION</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-brand-gray-light">
                      {filteredEvents.map((evt) => {
                        const claimedTicket = myTickets.find((t) => t.Event_id === evt.Event_id && t.RSVP_status !== 'Refunded');
                        const isPaid = Boolean(evt.is_paid) && evt.payment_mode !== 'FREE' && Number(evt.ticket_price_paise) > 0;
                        const showAsPaid = isPaid && !isStaffUser;
                        const isFull = (evt.Current_rsvps || 0) >= evt.Max_capacity;
                        const isEnded = new Date(evt.End_datetime).getTime() <= nowTs;
                        return (
                          <tr key={evt.Event_id} className="hover:bg-brand-off-white/50">
                            <td className="py-4 px-6">
                              <div className="font-bold text-brand-black">{evt.Title}</div>
                              <div className="text-[11px] text-brand-gray">{evt.Club?.Club_name}</div>
                            </td>
                            <td className="py-4 px-6 font-bold">
                              {isStaffUser ? <span className="text-emerald-700">STAFF OPEN</span> : showAsPaid ? formatInr(evt.ticket_price_paise) : <span className="text-emerald-700">FREE</span>}
                            </td>
                            <td className="py-4 px-6 text-brand-gray">{evt.CampusLocation?.Name}</td>
                            <td className="py-4 px-6 text-brand-gray">{evt.Current_rsvps || 0} / {evt.Max_capacity}</td>
                            <td className="py-4 px-6 text-right">
                              {claimedTicket?.RSVP_status === 'PendingPayment' ? (
                                <button
                                  onClick={() => openCheckoutForOrder(claimedTicket.order_id || claimedTicket.PaymentOrder?.order_id)}
                                  className="btn-pill-yellow btn-pill-sm cursor-pointer"
                                >
                                  PAY NOW
                                </button>
                              ) : claimedTicket ? (
                                <button
                                  onClick={() => setActiveTicketModal({ ticket: claimedTicket, event: evt })}
                                  className="pill-badge bg-green-50 text-green-700 border border-green-200 cursor-pointer"
                                >
                                  VIEW QR
                                </button>
                              ) : isEnded ? (
                                <span className="pill-badge bg-slate-100 text-slate-500">ENDED</span>
                              ) : isStaffUser ? (
                                <span className="pill-badge bg-emerald-50 text-emerald-700 border border-emerald-200">NO PASS NEEDED</span>
                              ) : isPaid && isFull ? (
                                <span className="pill-badge bg-slate-100 text-slate-500">SOLD OUT</span>
                              ) : (
                                <button
                                  onClick={() => handleBookEvent(evt)}
                                  className={`${showAsPaid ? 'btn-pill-yellow' : 'btn-pill-black'} btn-pill-sm cursor-pointer`}
                                >
                                  {user ? (showAsPaid ? `PAY ${formatInr(evt.ticket_price_paise)}` : 'FREE PASS') : 'SIGN IN'}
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
                <p className="text-sm text-brand-gray max-w-md mx-auto">
                  Event passes are issued to Students and Visitors. Sign in or create a free Visitor account to book passes and view your signed QR codes.
                </p>
                <div className="flex flex-wrap justify-center gap-3">
                  <button
                    onClick={() => navigate(`/login?redirect=${encodeURIComponent('/events?tab=my-passes')}`, { state: { from: '/events?tab=my-passes' } })}
                    className="btn-pill-yellow cursor-pointer"
                  >
                    SIGN IN
                  </button>
                  <button
                    onClick={() => navigate(`/register?role=Visitor&redirect=${encodeURIComponent('/events?tab=my-passes')}`, { state: { from: '/events?tab=my-passes' } })}
                    className="btn-pill-outline cursor-pointer"
                  >
                    REGISTER AS VISITOR
                  </button>
                </div>
              </div>
            ) : myTickets.length === 0 ? (
              <div className="p-16 text-center rounded-2xl bg-white/85 backdrop-blur-sm border border-brand-gray-light shadow-card space-y-4">
                <div className="w-14 h-14 mx-auto rounded-full bg-brand-yellow flex items-center justify-center">
                  <Ticket size={24} className="text-brand-black" />
                </div>
                <h3 className="font-condensed text-xl tracking-wider text-brand-black">NO PASSES YET</h3>
                <p className="text-sm text-brand-gray max-w-sm mx-auto">
                  Browse campus events to claim a free RSVP or book a paid event pass.
                </p>
                <button onClick={() => setSearchParams({})} className="btn-pill-black cursor-pointer">
                  BROWSE EVENTS
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {myTickets.map((t, idx) => {
                  const ord = t.PaymentOrder;
                  const isPendingPay = t.RSVP_status === 'PendingPayment';
                  const badgeText = t.Checked_in
                    ? 'CHECKED IN'
                    : isPendingPay && ord?.status === 'PendingVerification'
                      ? 'VERIFYING UTR'
                      : isPendingPay
                        ? 'PAYMENT PENDING'
                        : t.RSVP_status === 'Refunded'
                          ? ord?.status === 'RefundPending'
                            ? 'REFUND PENDING'
                            : 'REFUNDED'
                          : (t.RSVP_status || 'CONFIRMED').toUpperCase();

                  return (
                    <div
                      key={t.Ticket_code || idx}
                      className="rounded-2xl p-6 bg-brand-black text-white border border-white/10 shadow-xl space-y-4 flex flex-col justify-between"
                    >
                      <div className="flex items-center justify-between border-b border-white/10 pb-3">
                        <span className="text-[10px] uppercase font-mono tracking-widest text-white/50">
                          {t.Ticket_code}
                        </span>
                        <span className={`pill-badge ${
                          t.Checked_in
                            ? 'bg-emerald-400 text-brand-black'
                            : isPendingPay || t.RSVP_status === 'Waitlisted'
                              ? 'bg-amber-300 text-brand-black'
                              : t.RSVP_status === 'Refunded'
                                ? 'bg-sky-300 text-brand-black'
                                : 'bg-brand-yellow text-brand-black'
                        }`}>
                          {badgeText}
                        </span>
                      </div>
                      <div className="space-y-1">
                        <h3 className="font-condensed text-lg tracking-wider text-white">
                          {(t.event?.Title || t.Event?.Title || 'CAMPUS EVENT').toUpperCase()}
                        </h3>
                        <div className="text-xs text-white/50">
                          {user?.name} • {user?.role}
                          {t.amount_paise > 0 && ` • ${formatInr(t.amount_paise)}`}
                        </div>
                        {ord?.utr_reference && (
                          <div className="text-[10px] font-mono text-amber-300">UTR: {ord.utr_reference}</div>
                        )}
                      </div>
                      <div className="flex gap-2">
                        {isPendingPay ? (
                          <button
                            onClick={() => openCheckoutForOrder(t.order_id || ord?.order_id)}
                            className="btn-pill-yellow flex-1 justify-center cursor-pointer text-xs"
                          >
                            <Clock size={14} /> {ord?.status === 'PendingVerification' ? 'VIEW ORDER' : 'COMPLETE PAYMENT'}
                          </button>
                        ) : (
                          <button
                            onClick={() => setActiveTicketModal({ ticket: t, event: t.event || t.Event })}
                            className="btn-pill-yellow flex-1 justify-center cursor-pointer text-xs"
                          >
                            <QrCode size={14} /> VIEW QR PASS
                          </button>
                        )}
                        {!t.Checked_in && !['Cancelled', 'Refunded'].includes(t.RSVP_status) && t.Ticket_id && (
                          <button
                            onClick={() => handleCancelTicket(t.Ticket_id)}
                            title="Cancel pass"
                            className="p-2.5 rounded-full bg-white/10 hover:bg-red-500/80 text-white transition-colors cursor-pointer"
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Interactive Dual-Mode Payment Wall Modal */}
      {checkoutModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-brand-gray-light p-6 shadow-2xl space-y-4 relative max-h-[92vh] overflow-y-auto">
            <button
              onClick={() => setCheckoutModal(null)}
              aria-label="Close checkout modal"
              className="absolute top-4 right-4 text-brand-gray hover:text-brand-black cursor-pointer"
            >
              <X size={18} />
            </button>

            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="pill-badge-yellow">
                  {checkoutModal.order?.provider === 'RAZORPAY_TEST' ? 'RAZORPAY TEST MODE' : 'ZERO-FEE DIRECT UPI'}
                </span>
                {checkoutModal.order?.status === 'Created' && (
                  <HoldCountdown expiresAt={checkoutModal.expiresAt || checkoutModal.order?.seat_hold_expires_at} />
                )}
              </div>
              <h3 className="font-condensed text-2xl text-brand-black pt-1">
                {checkoutModal.event?.Title}
              </h3>
              <div className="flex items-baseline justify-between text-xs text-brand-gray">
                <span>Ref: <strong className="font-mono text-brand-black">{checkoutModal.order?.merchant_txn_ref}</strong></span>
                <span className="text-xl font-extrabold text-brand-black">
                  {formatInr(checkoutModal.order?.amount_paise)}
                </span>
              </div>
            </div>

            {checkoutError && (
              <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
                {checkoutError}
              </div>
            )}

            {checkoutModal.order?.status === 'PendingVerification' ? (
              <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs space-y-1.5">
                <div className="font-bold flex items-center gap-1.5">
                  <Clock size={14} /> Awaiting Organizer Verification
                </div>
                <p>UTR submitted: <strong className="font-mono">{checkoutModal.order.utr_reference}</strong>. Your seat stays held while the organizer confirms the bank credit.</p>
              </div>
            ) : checkoutModal.order?.provider === 'RAZORPAY_TEST' ? (
              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-brand-off-white border border-brand-gray-light text-xs space-y-1">
                  <div className="font-bold text-brand-black flex items-center gap-1.5">
                    <CreditCard size={14} className="text-amber-500" /> Razorpay Sandbox Checkout
                  </div>
                  <p className="text-brand-gray">Test cards &amp; UPI handles only — no real money is charged.</p>
                  {!checkoutModal.razorpayConfigured && (
                    <p className="text-amber-800 font-semibold pt-1">
                      Add free Razorpay Test Mode keys (<code>RAZORPAY_KEY_ID</code>, <code>RAZORPAY_KEY_SECRET</code>) in <code>backend/.env</code> to enable checkout.
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  disabled={checkoutBusy}
                  onClick={handleRazorpayPay}
                  className="btn-pill-yellow w-full justify-center cursor-pointer disabled:opacity-50"
                >
                  {checkoutBusy ? 'OPENING CHECKOUT...' : `PAY ${formatInr(checkoutModal.order?.amount_paise)} (TEST MODE)`}
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {checkoutModal.upi?.upiQrDataUrl && (
                  <div className="p-4 rounded-xl bg-brand-off-white border border-brand-gray-light flex flex-col items-center space-y-2">
                    <img
                      src={checkoutModal.upi.upiQrDataUrl}
                      alt="UPI Payment QR"
                      className="w-44 h-44 rounded-lg bg-white p-1.5 border border-brand-gray-light"
                    />
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-mono font-bold text-brand-black">{checkoutModal.upi.upiVpa}</span>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(checkoutModal.upi.upiVpa);
                          setCopiedVpa(true);
                          setTimeout(() => setCopiedVpa(false), 1800);
                        }}
                        className="text-amber-700 hover:text-brand-black inline-flex items-center gap-1 font-bold cursor-pointer"
                      >
                        <Copy size={12} /> {copiedVpa ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                    <a
                      href={checkoutModal.upi.upiUri}
                      className="btn-pill-black btn-pill-sm text-[11px] inline-flex items-center gap-1.5"
                    >
                      <Smartphone size={12} /> OPEN IN UPI APP
                    </a>
                  </div>
                )}

                <form onSubmit={handleSubmitUtr} className="space-y-3">
                  <div>
                    <label className="label-dbtm">12-Digit UPI UTR / Reference No.</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={12}
                      required
                      value={utrInput}
                      onChange={(e) => setUtrInput(e.target.value.replace(/\D/g, '').slice(0, 12))}
                      placeholder="e.g. 412345678901"
                      className="input-dbtm font-mono"
                    />
                  </div>
                  <div>
                    <label className="label-dbtm">Your UPI ID (Optional)</label>
                    <input
                      type="text"
                      value={payerVpaInput}
                      onChange={(e) => setPayerVpaInput(e.target.value)}
                      placeholder="yourname@okaxis"
                      className="input-dbtm"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={checkoutBusy || utrInput.length !== 12}
                    className="btn-pill-yellow w-full justify-center cursor-pointer disabled:opacity-50"
                  >
                    {checkoutBusy ? 'SUBMITTING...' : 'SUBMIT UTR & CONFIRM HOLD'}
                  </button>
                </form>
              </div>
            )}

            {checkoutModal.event?.refund_policy && (
              <p className="text-[10px] text-brand-gray border-t border-brand-gray-light pt-2">
                Refund policy: {checkoutModal.event.refund_policy}
              </p>
            )}
          </div>
        </div>
      )}

      {/* Signed QR Pass Modal */}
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
                {activeTicketModal.ticket?.RSVP_status === 'Waitlisted' ? 'WAITLIST TOKEN' : 'HMAC-SIGNED PASS'}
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
              <div className="text-brand-yellow pt-1 flex items-center justify-center gap-1 font-bold">
                <CheckCircle2 size={12} />
                {activeTicketModal.ticket?.Checked_in ? 'SCANNED AT TURNSTILE GATE' : 'CRYPTOGRAPHICALLY SIGNED PASS'}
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

      {/* Host Event Modal (with Dual-Mode Payment Wall Settings) */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white border border-brand-gray-light p-6 sm:p-8 shadow-2xl space-y-4 max-h-[92vh] overflow-y-auto">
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

            <form onSubmit={handleCreateEvent} className="space-y-3.5">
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
                  {hostableClubs.map((c) => (
                    <option key={c.Club_id} value={c.Club_id}>{c.Club_name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label-dbtm">Description</label>
                <textarea
                  required rows={2} value={newEvent.Description}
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
                    type="number" min="1" max="5000" value={newEvent.Max_capacity}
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
                    type="datetime-local" required
                    min={minEndLocal}
                    value={newEvent.End_datetime}
                    onChange={(e) => setNewEvent({ ...newEvent, End_datetime: e.target.value })}
                    className="input-dbtm"
                  />
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-brand-off-white border border-brand-gray-light space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="label-dbtm">Ticket / Payment Mode</label>
                    <select
                      value={newEvent.payment_mode}
                      onChange={(e) => setNewEvent({ ...newEvent, payment_mode: e.target.value })}
                      className="input-dbtm"
                    >
                      <option value="FREE">Free RSVP Pass</option>
                      <option value="UPI_MANUAL">Paid — Direct UPI QR / UTR (₹0 Fee)</option>
                      <option value="RAZORPAY_TEST">Paid — Razorpay Test Mode</option>
                    </select>
                  </div>
                  {newEvent.payment_mode !== 'FREE' && (
                    <div>
                      <label className="label-dbtm">Price (INR ₹)</label>
                      <input
                        type="number" min="1" step="0.01" required
                        value={newEvent.ticket_price_inr}
                        onChange={(e) => setNewEvent({ ...newEvent, ticket_price_inr: e.target.value })}
                        placeholder="e.g. 199"
                        className="input-dbtm"
                      />
                    </div>
                  )}
                </div>

                {newEvent.payment_mode === 'UPI_MANUAL' && (
                  <div className="space-y-2">
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="label-dbtm">Organizer / Club UPI ID</label>
                        <input
                          type="text" required value={newEvent.upi_vpa}
                          onChange={(e) => setNewEvent({ ...newEvent, upi_vpa: e.target.value })}
                          placeholder="clubname@okaxis"
                          className="input-dbtm font-mono text-xs"
                        />
                      </div>
                      <div>
                        <label className="label-dbtm">Payee Name</label>
                        <input
                          type="text" value={newEvent.upi_payee_name}
                          onChange={(e) => setNewEvent({ ...newEvent, upi_payee_name: e.target.value })}
                          className="input-dbtm text-xs"
                        />
                      </div>
                    </div>
                    <label className="inline-flex items-center gap-2 text-[11px] text-brand-gray-dark cursor-pointer">
                      <input
                        type="checkbox"
                        checked={newEvent.upi_is_merchant}
                        onChange={(e) => setNewEvent({ ...newEvent, upi_is_merchant: e.target.checked })}
                      />
                      <span>Verified P2M merchant VPA only <em>(leave unchecked for personal UPI IDs like GPay/PhonePe/Kotak)</em></span>
                    </label>
                  </div>
                )}

                {newEvent.payment_mode !== 'FREE' && (
                  <div>
                    <label className="label-dbtm">Refund Policy (Optional)</label>
                    <input
                      type="text"
                      value={newEvent.refund_policy}
                      onChange={(e) => setNewEvent({ ...newEvent, refund_policy: e.target.value })}
                      placeholder="e.g. Full refund up to 24 hours before event"
                      className="input-dbtm text-xs"
                    />
                  </div>
                )}

                <p className="text-[11px] text-brand-gray font-medium">
                  Passes apply to <strong>Students</strong> and <strong>Visitors</strong> only — campus staff have open entry without a pass.
                </p>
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
