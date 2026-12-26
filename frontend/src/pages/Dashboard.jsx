import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Calendar, ArrowRight, MapPin, Navigation, QrCode, Users, Radio, Shield,
  ChevronRight, Megaphone
} from 'lucide-react';
import { campusMedia } from '../assets/campusMedia';
import useScrollReveal from '../hooks/useScrollReveal';
import { API_BASE, apiFetch } from '../lib/api';

const Dashboard = () => {
  const navigate = useNavigate();
  const [locations, setLocations] = useState([]);
  const [events, setEvents] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeCapability, setActiveCapability] = useState(0);

  useScrollReveal(loading);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [locRes, evtRes, annRes] = await Promise.all([
          fetch(`${API_BASE}/api/locations`),
          apiFetch('/api/events'),
          fetch(`${API_BASE}/api/announcements`)
        ]);
        if (locRes.ok) setLocations(await locRes.json());
        if (evtRes.ok) {
          const allEvents = await evtRes.json();
          const nowMs = Date.now();
          setEvents(allEvents.filter((e) => new Date(e.End_datetime).getTime() > nowMs));
        }
        if (annRes.ok) setAnnouncements(await annRes.json());
      } catch (err) {
        console.error('Failed to load dashboard data:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, []);

  const capabilities = [
    {
      icon: <Navigation size={20} />,
      title: 'Indoor Wayfinding',
      desc: 'Navigate between buildings, floors, and corridors with Dijkstra shortest-path routing and accessible stair-free options.',
      image: campusMedia.capabilities.wayfinding
    },
    {
      icon: <Calendar size={20} />,
      title: 'Live Event Registry',
      desc: 'Browse, search, and filter campus events with real-time RSVP quota tracking and venue clash prevention.',
      image: campusMedia.capabilities.eventRegistry
    },
    {
      icon: <QrCode size={20} />,
      title: 'Digital Passbook',
      desc: 'Generate HMAC-signed QR admission passes for Students and Visitors (campus staff have open entry).',
      image: campusMedia.capabilities.digitalPassbook
    },
    {
      icon: <Radio size={20} />,
      title: 'Peer Location Radar',
      desc: 'Campus members can share time-bound live locations with classmates via encrypted Socket.io sessions.',
      image: campusMedia.capabilities.peerRadar
    },
    {
      icon: <Shield size={20} />,
      title: 'Turnstile Scanner',
      desc: 'Real-time QR ticket verification for campus security gates with full audit logging.',
      image: campusMedia.capabilities.turnstileScanner
    },
  ];

  const locationImages = [
    campusMedia.locations.turing,
    campusMedia.locations.library,
    campusMedia.locations.makerspace,
    campusMedia.locations.cafeteria,
    campusMedia.locations.sports,
    campusMedia.locations.auditorium,
    campusMedia.locations.medical,
    campusMedia.locations.admin,
  ];

  const getLocationImage = (index) => locationImages[index % locationImages.length];

  const getCategoryBadge = (name) => {
    if (!name) return 'CAMPUS';
    const lower = name.toLowerCase();
    if (lower.includes('academic') || lower.includes('comput') || lower.includes('turing')) return 'ACADEMIC';
    if (lower.includes('librar') || lower.includes('study')) return 'LIBRARY';
    if (lower.includes('food') || lower.includes('cafe')) return 'DINING';
    if (lower.includes('sport') || lower.includes('arena')) return 'SPORTS';
    if (lower.includes('tech') || lower.includes('lab') || lower.includes('maker')) return 'TECH LAB';
    if (lower.includes('health') || lower.includes('support')) return 'SUPPORT';
    return 'CAMPUS';
  };

  const getEventBadge = (title) => {
    if (!title) return 'EVENT';
    const lower = title.toLowerCase();
    if (lower.includes('hack') || lower.includes('ai')) return 'HACKATHON';
    if (lower.includes('robot') || lower.includes('drone')) return 'ROBOTICS';
    if (lower.includes('music') || lower.includes('acoustic') || lower.includes('art')) return 'ARTS';
    if (lower.includes('esport') || lower.includes('basketball') || lower.includes('game')) return 'ATHLETICS';
    if (lower.includes('career') || lower.includes('fair')) return 'CAREER';
    return 'EVENT';
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  };

  const getEventImage = (title) => {
    if (!title) return campusMedia.events.hackathon;
    const lower = title.toLowerCase();
    if (lower.includes('hack') || lower.includes('ai')) return campusMedia.events.hackathon;
    if (lower.includes('robot') || lower.includes('drone')) return campusMedia.events.robotics;
    if (lower.includes('music') || lower.includes('acoustic') || lower.includes('art')) return campusMedia.events.music;
    if (lower.includes('esport') || lower.includes('basketball') || lower.includes('game')) return campusMedia.events.esports;
    if (lower.includes('career') || lower.includes('fair')) return campusMedia.events.career;
    return campusMedia.events.hackathon;
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center pt-[72px]">
        <div className="text-center">
          <div className="w-12 h-12 rounded-full bg-brand-yellow animate-pulse mx-auto mb-4"></div>
          <p className="font-condensed text-xl tracking-wider text-brand-gray">LOADING CAMPUS DATA...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="pt-[72px]">

      <section className="relative overflow-hidden py-20 sm:py-24 lg:py-28 bg-white border-b border-brand-gray-light z-10">
        <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none">
          <img
            src="/campus_hero.jpg"
            alt="Campus Aerial View"
            className="w-full h-full object-cover object-center scale-100 opacity-90 transition-opacity duration-700"
          />
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background: 'linear-gradient(to right, rgba(255,255,255,0.98) 0%, rgba(255,255,255,0.92) 28%, rgba(255,255,255,0.72) 42%, rgba(255,255,255,0.35) 58%, rgba(255,255,255,0) 75%)'
            }}
          />
        </div>

        <div className="section-container relative z-10">
          <div className="max-w-3xl">
            <div className="pill-badge-yellow mb-6 reveal">SMART CAMPUS PORTAL</div>
            <h1 className="heading-display text-5xl sm:text-7xl lg:text-[90px] text-brand-black mb-6 reveal reveal-delay-1 leading-none drop-shadow-xs">
              NAVIGATE.<br />
              DISCOVER.<br />
              <span className="text-brand-yellow">CONNECT.</span>
            </h1>
            <p className="text-brand-gray text-base sm:text-lg max-w-xl mb-8 font-medium leading-relaxed reveal reveal-delay-2">
              Interactive campus maps, live event discovery, and digital admission passes — your entire university experience in one platform.
            </p>
            <div className="flex flex-wrap gap-3 reveal reveal-delay-3">
              <Link to="/map" className="btn-pill-black shadow-md">
                EXPLORE MAP <ArrowRight size={16} />
              </Link>
              <Link to="/events" className="btn-pill-outline bg-white/90 backdrop-blur-sm">
                BROWSE EVENTS
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section className="py-16 sm:py-20 bg-transparent reveal">
        <div className="section-container">
          <div className="max-w-4xl">
            <p className="heading-display text-2xl sm:text-3xl lg:text-4xl text-brand-black leading-tight">
              WE CONNECT STUDENTS, FACULTY, AND CAMPUS VISITORS TO EVERY BUILDING, EVENT, AND OPPORTUNITY — <span className="text-brand-yellow">POWERED BY REAL-TIME DATA.</span>
            </p>
            <Link to="/map" className="inline-flex items-center gap-2 mt-6 text-sm font-bold text-brand-black border-b-2 border-brand-black hover:border-brand-yellow hover:text-brand-yellow transition-colors">
              EXPLORE THE CAMPUS MAP <ArrowRight size={14} />
            </Link>
          </div>
        </div>
      </section>

      {/* UNIFIED CAMPUS ANNOUNCEMENTS FEED */}
      {announcements.length > 0 && (
        <section className="pb-12 bg-transparent reveal">
          <div className="section-container">
            <div className="flex items-center justify-between mb-6">
              <div>
                <div className="pill-badge-yellow mb-2 inline-flex items-center gap-1.5">
                  <Megaphone size={12} /> UNIFIED NOTICE BOARD
                </div>
                <h2 className="heading-display text-2xl sm:text-3xl text-brand-black">
                  LIVE CAMPUS & DEPARTMENT ANNOUNCEMENTS
                </h2>
              </div>
            </div>
            <div className="grid md:grid-cols-3 gap-4">
              {announcements.slice(0, 3).map((ann) => (
                <div key={ann.Announcement_id} className="p-5 rounded-2xl bg-white border border-brand-gray-light shadow-card space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="pill-badge-black text-[10px]">
                      {(ann.Scope || 'Campus').toUpperCase()}
                    </span>
                    <span className="text-[11px] text-brand-gray font-medium">
                      {formatDate(ann.Created_at)}
                    </span>
                  </div>
                  <h3 className="font-bold text-sm text-brand-black leading-snug">{ann.Title}</h3>
                  <p className="text-xs text-brand-gray line-clamp-3 leading-relaxed">{ann.Message}</p>
                  <div className="pt-2 border-t border-brand-gray-light text-[11px] font-semibold text-brand-gray-dark flex items-center justify-between">
                    <span>{ann.Club?.Club_name || ann.Department || 'Campus Administration'}</span>
                    <span>{ann.User?.Name}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      <section className="py-16 sm:py-20 bg-transparent reveal">
        <div className="section-container">
          <div className="grid lg:grid-cols-2 gap-0 rounded-3xl overflow-hidden shadow-card">
            <div className="bg-brand-yellow p-8 sm:p-12 flex flex-col justify-between">
              <div>
                <h2 className="heading-display text-3xl sm:text-4xl text-brand-black mb-2">
                  WHAT CAMPUSSYNC<br />CAN DO FOR YOU
                </h2>
                <p className="text-brand-black/60 text-sm font-medium mb-8">
                  A unified platform designed for the modern campus experience.
                </p>
              </div>

              <div className="space-y-1">
                {capabilities.map((cap, i) => (
                  <button
                    key={i}
                    onClick={() => setActiveCapability(i)}
                    className={`w-full text-left px-4 py-3.5 rounded-xl flex items-center gap-3 transition-all cursor-pointer ${
                      activeCapability === i
                        ? 'bg-brand-black text-white shadow-md'
                        : 'text-brand-black hover:bg-brand-black/10'
                    }`}
                  >
                    <span className={activeCapability === i ? 'text-brand-yellow' : ''}>{cap.icon}</span>
                    <span className="font-condensed text-lg tracking-wider">{cap.title.toUpperCase()}</span>
                    <ChevronRight size={16} className="ml-auto" />
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-white/95 backdrop-blur-md p-8 sm:p-12 flex flex-col justify-between">
              <div>
                <div className="pill-badge-black mb-4">
                  {capabilities[activeCapability].title.toUpperCase()}
                </div>
                <h3 className="heading-display text-2xl sm:text-3xl text-brand-black mb-3">
                  {capabilities[activeCapability].title.toUpperCase()}
                </h3>
                <p className="text-brand-gray text-sm leading-relaxed mb-8">
                  {capabilities[activeCapability].desc}
                </p>
              </div>
              <div className="rounded-2xl overflow-hidden h-48 sm:h-64 shadow-md bg-brand-off-white">
                <img
                  key={activeCapability}
                  src={capabilities[activeCapability].image}
                  alt={capabilities[activeCapability].title}
                  className="w-full h-full object-cover transition-opacity duration-300"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="py-16 sm:py-20 bg-transparent">
        <div className="section-container">
          <div className="flex flex-col sm:flex-row items-start sm:items-end justify-between gap-4 mb-10 reveal">
            <div>
              <div className="pill-badge-yellow mb-3">CAMPUS DIRECTORY</div>
              <h2 className="heading-display text-3xl sm:text-4xl lg:text-5xl text-brand-black">
                EXPLORE OUR VENUES
              </h2>
            </div>
            <Link to="/map" className="btn-pill-outline btn-pill-sm">
              VIEW ALL ON MAP <ArrowRight size={14} />
            </Link>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {locations.slice(0, 6).map((loc, i) => (
              <div
                key={loc.Location_id || i}
                onClick={() => navigate(`/map?to=${loc.Location_id}`)}
                className="card-dbtm cursor-pointer reveal"
                style={{ transitionDelay: `${i * 0.08}s` }}
              >
                <div className="relative h-52 overflow-hidden">
                  <img
                    src={getLocationImage(i)}
                    alt={loc.Name}
                    className="w-full h-full object-cover transition-transform duration-500 hover:scale-105"
                  />
                  <div className="absolute top-3 left-3">
                    <span className="pill-badge-black">
                      {getCategoryBadge(loc.LocationCategory?.Category_name || loc.Building_name)}
                    </span>
                  </div>
                </div>
                <div className="p-5">
                  <h3 className="font-condensed text-xl tracking-wider text-brand-black mb-1">
                    {(loc.Name || '').toUpperCase()}
                  </h3>
                  <div className="flex items-center gap-1.5 text-brand-gray text-xs font-medium">
                    <MapPin size={12} />
                    <span>{loc.Building_name} • {loc.Floor_level}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="py-6 bg-brand-black overflow-hidden">
        <div className="marquee-container">
          <div className="marquee-content">
            {[...Array(2)].map((_, setIdx) => (
              <React.Fragment key={setIdx}>
                {['LIVE CAMPUS PULSE', 'SMART NAVIGATION', 'DIGITAL PASSES', 'REAL-TIME EVENTS', 'PEER LOCATION', 'INDOOR WAYFINDING', 'QR VERIFICATION'].map((text, i) => (
                  <span key={`${setIdx}-${i}`} className="inline-flex items-center gap-6 mx-6">
                    <span className="font-condensed text-2xl sm:text-3xl tracking-wider text-white">{text}</span>
                    <span className="w-2 h-2 rounded-full bg-brand-yellow"></span>
                  </span>
                ))}
              </React.Fragment>
            ))}
          </div>
        </div>
      </section>

      <section className="py-16 sm:py-20 bg-transparent">
        <div className="section-container">
          <div className="flex flex-col sm:flex-row items-start sm:items-end justify-between gap-4 mb-10 reveal">
            <div>
              <div className="pill-badge-yellow mb-3">WHAT'S HAPPENING</div>
              <h2 className="heading-display text-3xl sm:text-4xl lg:text-5xl text-brand-black">
                UPCOMING EVENTS
              </h2>
            </div>
            <Link to="/events" className="btn-pill-outline btn-pill-sm">
              VIEW ALL EVENTS <ArrowRight size={14} />
            </Link>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {events.slice(0, 6).map((evt, i) => (
              <div
                key={evt.Event_id || i}
                className="card-dbtm cursor-pointer reveal"
                style={{ transitionDelay: `${i * 0.08}s` }}
                onClick={() => navigate(`/events?q=${encodeURIComponent(evt.Title || '')}`)}
              >
                <div className="relative h-52 overflow-hidden">
                  <img
                    src={getEventImage(evt.Title)}
                    alt={evt.Title}
                    className="w-full h-full object-cover transition-transform duration-500 hover:scale-105"
                  />
                  <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
                    <span className="pill-badge-black">
                      {getEventBadge(evt.Title)}
                    </span>
                    <span className={`pill-badge font-bold ${
                      evt.staff_open_access
                        ? 'bg-emerald-500 text-white'
                        : evt.is_paid && Number(evt.ticket_price_paise) > 0
                          ? 'bg-brand-yellow text-brand-black'
                          : 'bg-emerald-500 text-white'
                    }`}>
                      {evt.staff_open_access
                        ? 'OPEN TO STAFF'
                        : evt.is_paid && Number(evt.ticket_price_paise) > 0
                          ? `₹${(Number(evt.ticket_price_paise) / 100).toFixed(0)}`
                          : 'FREE PASS'}
                    </span>
                  </div>
                </div>
                <div className="p-5">
                  <h3 className="font-condensed text-xl tracking-wider text-brand-black mb-2">
                    {(evt.Title || '').toUpperCase()}
                  </h3>
                  <p className="text-brand-gray text-xs font-medium line-clamp-2 mb-3">
                    {evt.Description}
                  </p>
                  <div className="flex items-center justify-between text-xs text-brand-gray">
                    <div className="flex items-center gap-1.5">
                      <Calendar size={12} />
                      <span>{formatDate(evt.Start_datetime)}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Users size={12} />
                      <span>{evt.Current_rsvps || 0}/{evt.Max_capacity || 100}</span>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="relative h-[40vh] sm:h-[50vh] overflow-hidden reveal">
        <img
          src={campusMedia.event}
          alt="Campus events"
          className="w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-brand-black/70 flex items-center justify-center">
          <div className="text-center">
            <h2 className="heading-display text-4xl sm:text-6xl lg:text-7xl text-white mb-6">
              EXPLORE THE<br /><span className="text-brand-yellow">CAMPUS MAP</span>
            </h2>
            <Link to="/map" className="btn-pill-yellow">
              OPEN INTERACTIVE MAP <ArrowRight size={16} />
            </Link>
          </div>
        </div>
      </section>

    </div>
  );
};

export default Dashboard;
