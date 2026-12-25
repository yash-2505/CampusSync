import React from 'react';
import { Routes, Route, useLocation, Link } from 'react-router-dom';
import Navbar from './components/layout/Navbar';
import Footer from './components/layout/Footer';
import Dashboard from './pages/Dashboard';
import Events from './pages/Events';
import MapPage from './pages/MapPage';
import Login from './pages/Login';
import Register from './pages/Register';
import AdminDashboard from './pages/AdminDashboard';
import ManagePortal from './pages/ManagePortal';
import VerifyPass from './pages/VerifyPass';
import AccountPage from './pages/AccountPage';
import CursorGrid from './components/ui/CursorGrid';
import ClickSpark from './components/ui/ClickSpark';
import { useAuth } from './context/AuthContext';
import { ArrowLeft, ShieldCheck, ClipboardList, Lock } from 'lucide-react';

function AuthLoadingScreen() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-brand-off-white text-brand-black">
      <div className="text-center space-y-3">
        <div className="w-10 h-10 rounded-full border-4 border-brand-yellow border-t-brand-black animate-spin mx-auto" />
        <div className="text-xs font-semibold text-brand-gray">Restoring session...</div>
      </div>
    </div>
  );
}

function AccessDenied({ requiredRole }) {
  return (
    <div className="max-w-md mx-auto mt-24 p-8 rounded-2xl bg-white border border-brand-gray-light shadow-card text-center space-y-4">
      <div className="w-12 h-12 rounded-full bg-brand-yellow mx-auto flex items-center justify-center text-brand-black">
        <Lock size={20} />
      </div>
      <h2 className="heading-display text-2xl text-brand-black">ACCESS RESTRICTED</h2>
      <p className="text-xs text-brand-gray font-medium">
        This page requires a <strong>{requiredRole}</strong> session. Sign in with an authorized account to continue.
      </p>
      <div className="flex justify-center gap-3 pt-2">
        <Link to="/login" className="btn-pill-yellow btn-pill-sm">SIGN IN</Link>
        <Link to="/" className="btn-pill-outline btn-pill-sm">BACK HOME</Link>
      </div>
    </div>
  );
}

function NotFound() {
  return (
    <div className="max-w-md mx-auto pt-36 pb-20 px-4 text-center space-y-4">
      <div className="heading-display text-6xl text-brand-black">404</div>
      <p className="text-sm text-brand-gray">The page you requested does not exist on CampusSync.</p>
      <Link to="/" className="btn-pill-yellow inline-flex">RETURN HOME</Link>
    </div>
  );
}

function App() {
  const { user, authLoading } = useAuth();
  const location = useLocation();
  const isAuthRoute = location.pathname === '/login' || location.pathname === '/register';
  const isMapRoute = location.pathname === '/map';
  const isAdminRoute = location.pathname === '/admin';
  const isManageRoute = location.pathname === '/manage';

  if (authLoading && (isAdminRoute || isManageRoute || location.pathname === '/account')) {
    return <AuthLoadingScreen />;
  }

  if (isAuthRoute) {
    return (
      <ClickSpark sparkColor="#F4D000" sparkSize={10} sparkRadius={18} sparkCount={8} duration={400}>
        <div className="min-h-screen relative flex flex-col justify-center overflow-hidden bg-brand-off-white text-brand-black font-sans antialiased">
          <div className="fixed inset-0 pointer-events-none z-0">
            <CursorGrid
              cellSize={64}
              color="#222226"
              lineWidth={1.3}
              maxOpacity={0.85}
              fillOpacity={0.08}
              gridOpacity={0.06}
              reactToCursor={false}
              continuousMove={true}
              moveSpeed={0.8}
            />
          </div>
          <div className="relative z-10 w-full">
            <Routes>
              <Route path="/login" element={<Login />} />
              <Route path="/register" element={<Register />} />
            </Routes>
          </div>
        </div>
      </ClickSpark>
    );
  }

  if (isAdminRoute || isManageRoute) {
    const canAdmin = user?.role === 'Admin';
    const canManage = ['Admin', 'Club Organizer', 'Faculty/Staff'].includes(user?.role);

    return (
      <ClickSpark sparkColor="#F4D000" sparkSize={10} sparkRadius={18} sparkCount={8} duration={400}>
        <div className="min-h-screen flex flex-col bg-brand-off-white text-brand-black font-sans antialiased">
          <header className="sticky top-0 z-40 h-16 bg-white border-b border-brand-gray-light px-4 sm:px-8 flex items-center justify-between shadow-nav">
            <Link
              to="/"
              className="flex items-center gap-2 text-xs font-bold text-brand-gray-dark hover:text-brand-black transition-colors cursor-pointer"
            >
              <ArrowLeft size={16} />
              <span>Return to Portal</span>
            </Link>
            <div className="flex items-center gap-2">
              <div className="pill-badge-yellow flex items-center gap-1.5">
                {isAdminRoute ? <ShieldCheck size={12} /> : <ClipboardList size={12} />}
                <span>{isAdminRoute ? 'ADMIN PANEL' : `${user?.role?.toUpperCase() || 'STAFF'} CONSOLE`}</span>
              </div>
            </div>
          </header>

          <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
            <Routes>
              <Route
                path="/admin"
                element={canAdmin ? <AdminDashboard /> : <AccessDenied requiredRole="Admin" />}
              />
              <Route
                path="/manage"
                element={canManage ? <ManagePortal /> : <AccessDenied requiredRole="Club Organizer or Faculty/Staff" />}
              />
            </Routes>
          </main>
        </div>
      </ClickSpark>
    );
  }

  return (
    <ClickSpark sparkColor="#F4D000" sparkSize={10} sparkRadius={18} sparkCount={8} duration={400}>
      <div className="min-h-screen relative flex flex-col bg-white text-brand-black font-sans antialiased selection:bg-brand-yellow selection:text-brand-black">
        <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden">
          <CursorGrid
            cellSize={64}
            color="#222226"
            lineWidth={1.3}
            maxOpacity={0.85}
            fillOpacity={0.08}
            gridOpacity={0.06}
            reactToCursor={false}
            continuousMove={true}
            moveSpeed={0.8}
          />
        </div>

        <div className="relative z-10 flex flex-col min-h-screen">
          <Navbar />

          <main className={`flex-1 w-full ${isMapRoute ? 'pt-[72px] h-screen overflow-hidden' : ''}`}>
            <Routes>
              <Route path="/" element={<Dashboard />} />
              <Route path="/events" element={<Events />} />
              <Route path="/map" element={<MapPage />} />
              <Route path="/verify" element={<VerifyPass />} />
              <Route
                path="/account"
                element={user ? <AccountPage /> : <AccessDenied requiredRole="Authenticated" />}
              />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </main>

          {!isMapRoute && <Footer />}
        </div>
      </div>
    </ClickSpark>
  );
}

export default App;
