import React, { useState, useEffect, useMemo } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ShieldCheck, Menu, X, LogOut, ClipboardList } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import PillNav from '../ui/PillNav';

const BASE_LINKS = [
  { label: 'HOME', href: '/' },
  { label: 'CAMPUS MAP', href: '/map' },
  { label: 'EVENTS', href: '/events' },
];

const Navbar = () => {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 10);
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const isStaff = ['Admin', 'Club Organizer', 'Faculty/Staff'].includes(user?.role);

  const navLinks = useMemo(
    () =>
      isStaff
        ? [...BASE_LINKS]
        : [...BASE_LINKS, { label: 'MY PASSES', href: '/events?tab=my-passes' }],
    [isStaff]
  );

  const currentPath = location.pathname + (location.search || '');

  const activeHref = useMemo(() => {
    const exact = navLinks.find((item) => item.href === currentPath);
    if (exact) return exact.href;
    const base = navLinks.find((item) => item.href !== '/' && location.pathname.startsWith(item.href));
    return base ? base.href : location.pathname;
  }, [currentPath, location.pathname, navLinks]);

  const handleLogout = async () => {
    await logout();
    setMobileOpen(false);
    navigate('/login');
  };

  const canManage = user?.role === 'Club Organizer' || user?.role === 'Faculty/Staff';

  return (
    <nav className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${
      scrolled
        ? 'bg-white/90 backdrop-blur-xl border-b border-brand-gray-light/80 shadow-[0_4px_24px_rgba(0,0,0,0.06)]'
        : 'bg-white/75 backdrop-blur-lg border-b border-brand-gray-light/60 shadow-[0_2px_12px_rgba(0,0,0,0.03)]'
    }`}>
      <div className="absolute bottom-0 inset-x-0 h-[1.5px] bg-gradient-to-r from-transparent via-amber-400/40 via-yellow-400/50 to-transparent pointer-events-none" />

      <div className="section-container">
        <div className="flex items-center justify-between h-[72px]">
          <Link to="/" className="flex items-center gap-2.5 group cursor-pointer shrink-0">
            <img
              src="/campus_logo.svg"
              alt="CampusSync Logo"
              className="w-10 h-10 rounded-xl object-contain shadow-xs transition-all duration-300 group-hover:scale-105 group-hover:shadow-[0_4px_16px_rgba(245,158,11,0.25)]"
            />
            <div className="flex flex-col leading-none">
              <span className="font-bold text-lg text-brand-black tracking-tight flex items-center">
                Campus<span className="text-amber-500">Sync</span>
              </span>
              <span className="text-[9px] font-semibold tracking-wider text-brand-gray uppercase mt-0.5">
                Ahmedabad University
              </span>
            </div>
          </Link>

          <div className="hidden lg:flex items-center justify-center">
            <PillNav
              items={navLinks}
              activeHref={activeHref}
              baseColor="#0A0A0A"
              pillColor="#ffffff"
              hoveredPillTextColor="#ffffff"
              pillTextColor="#0A0A0A"
              ease="power3.easeOut"
              initialLoadAnimation={false}
            />
          </div>

          <div className="hidden lg:flex items-center gap-2.5 shrink-0">
            {user?.role === 'Admin' && (
              <Link to="/admin" className="btn-pill-yellow btn-pill-sm text-xs py-1.5 px-3 flex items-center gap-1.5 shadow-xs">
                <ShieldCheck size={12} />
                <span>ADMIN</span>
              </Link>
            )}

            {canManage && (
              <Link to="/manage" className="btn-pill-yellow btn-pill-sm text-xs py-1.5 px-3 flex items-center gap-1.5 shadow-xs">
                <ClipboardList size={12} />
                <span>{user.role === 'Faculty/Staff' ? 'FACULTY' : 'ORGANIZER'}</span>
              </Link>
            )}

            {user ? (
              <div className="flex items-center gap-1.5">
                <Link
                  to="/account"
                  title="Account & Security"
                  className="flex items-center gap-2.5 pl-1.5 pr-3.5 py-1.5 rounded-full bg-white border border-brand-gray-light hover:border-brand-black shadow-xs transition-all group cursor-pointer"
                >
                  <div className="w-7 h-7 rounded-full bg-brand-yellow text-brand-black flex items-center justify-center text-[11px] font-bold">
                    {(user.name || 'U').split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase()}
                  </div>
                  <div className="flex flex-col text-left leading-none">
                    <span className="text-xs font-bold text-brand-black group-hover:text-amber-600 transition-colors">
                      {user.name}
                    </span>
                    <span className="text-[9px] text-brand-gray font-medium capitalize">
                      {user.role || 'Student'}
                    </span>
                  </div>
                </Link>
                <button
                  onClick={handleLogout}
                  title="Sign out"
                  aria-label="Sign out"
                  className="p-2 rounded-full bg-white border border-brand-gray-light hover:border-red-300 hover:text-red-600 text-brand-gray transition-colors cursor-pointer"
                >
                  <LogOut size={14} />
                </button>
              </div>
            ) : (
              <Link to="/login" className="btn-pill-black btn-pill-sm text-xs shadow-xs">
                SIGN IN
              </Link>
            )}
          </div>

          <button
            onClick={() => setMobileOpen(!mobileOpen)}
            className="lg:hidden p-2 rounded-xl text-brand-black hover:bg-brand-off-white transition-colors cursor-pointer"
            aria-label="Toggle navigation menu"
          >
            {mobileOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="lg:hidden bg-white/95 backdrop-blur-xl border-b border-brand-gray-light shadow-xl animate-fade-in">
          <div className="section-container py-4 space-y-2">
            {navLinks.map((link) => (
              <Link
                key={link.href}
                to={link.href}
                onClick={() => setMobileOpen(false)}
                className={`block px-4 py-2.5 rounded-xl text-sm font-semibold transition-all ${
                  activeHref === link.href
                    ? 'bg-brand-black text-white shadow-xs'
                    : 'text-brand-gray-dark hover:bg-brand-off-white hover:text-brand-black'
                }`}
              >
                {link.label}
              </Link>
            ))}

            <div className="pt-3 border-t border-brand-gray-light mt-3 flex flex-col gap-2">
              {user?.role === 'Admin' && (
                <Link to="/admin" onClick={() => setMobileOpen(false)} className="btn-pill-yellow text-center py-2 text-xs">
                  ADMIN PANEL
                </Link>
              )}
              {canManage && (
                <Link to="/manage" onClick={() => setMobileOpen(false)} className="btn-pill-yellow text-center py-2 text-xs">
                  {user.role === 'Faculty/Staff' ? 'FACULTY CONSOLE' : 'ORGANIZER CONSOLE'}
                </Link>
              )}
              {user ? (
                <div className="flex gap-2">
                  <Link to="/account" onClick={() => setMobileOpen(false)} className="btn-pill-outline flex-1 text-center py-2 text-xs">
                    {user.name.toUpperCase()} ({user.role})
                  </Link>
                  <button onClick={handleLogout} className="btn-pill-black py-2 px-4 text-xs">
                    SIGN OUT
                  </button>
                </div>
              ) : (
                <Link to="/login" onClick={() => setMobileOpen(false)} className="btn-pill-black text-center py-2 text-xs">
                  SIGN IN
                </Link>
              )}
            </div>
          </div>
        </div>
      )}
    </nav>
  );
};

export default Navbar;
