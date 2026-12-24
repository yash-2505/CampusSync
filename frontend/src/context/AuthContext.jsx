import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { API_BASE, apiFetch } from '../lib/api';

const AuthContext = createContext();

export const DEMO_USERS = {
  bansi: {
    id: 1,
    name: 'Bansi Gothi',
    email: 'bansi.gothi@campus.edu',
    role: 'Student'
  },
  yash: {
    id: 2,
    name: 'Yash Rudani',
    email: 'yash.rudani@campus.edu',
    role: 'Club Organizer'
  },
  sifan: {
    id: 3,
    name: 'Sifan Halai',
    email: 'sifan.halai@campus.edu',
    role: 'Faculty/Staff'
  },
  dhairyaAilani: {
    id: 4,
    name: 'Dhairya Ailani',
    email: 'dhairya.ailani@campus.edu',
    role: 'Admin'
  },
  jeet: {
    id: 5,
    name: 'Jeet Raiyani',
    email: 'jeet.raiyani@campus.edu',
    role: 'Student'
  },
  dhairyaPatel: {
    id: 6,
    name: 'Dhairya Patel',
    email: 'dhairya.patel@campus.edu',
    role: 'Student'
  }
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => {
    const savedToken = localStorage.getItem('campussync_token');
    if (!savedToken || savedToken.startsWith('demo_token')) return null;
    const saved = localStorage.getItem('campussync_user');
    return saved ? JSON.parse(saved) : null;
  });

  const [token, setToken] = useState(() => {
    const savedToken = localStorage.getItem('campussync_token');
    if (!savedToken || savedToken.startsWith('demo_token')) return null;
    return savedToken;
  });

  const [myTickets, setMyTickets] = useState([]);

  const logout = useCallback(() => {
    setUser(null);
    setToken(null);
    setMyTickets([]);
    localStorage.removeItem('campussync_token');
    localStorage.removeItem('campussync_user');
    localStorage.removeItem('campussync_tickets');
  }, []);

  const refreshTickets = useCallback(async (explicitToken) => {
    const activeToken = explicitToken || localStorage.getItem('campussync_token');
    if (!activeToken || activeToken.startsWith('demo_token')) {
      setMyTickets([]);
      return;
    }
    try {
      const res = await fetch(`${API_BASE}/api/events/my-tickets`, {
        headers: { Authorization: `Bearer ${activeToken}` }
      });
      if (res.ok) {
        const rows = await res.json();
        const normalized = rows.map((t) => ({
          ...t,
          event: t.Event || t.event,
          bookedAt: t.Booked_at
        }));
        setMyTickets(normalized);
      }
    } catch (err) {
      console.error('Failed to sync tickets:', err);
    }
  }, []);

  useEffect(() => {
    const storedToken = localStorage.getItem('campussync_token');
    if (!storedToken || storedToken.startsWith('demo_token')) {
      localStorage.removeItem('campussync_token');
      localStorage.removeItem('campussync_user');
      localStorage.removeItem('campussync_tickets');
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const res = await apiFetch('/api/auth/me');
        if (!res.ok) {
          if (!cancelled) logout();
          return;
        }
        const data = await res.json();
        if (!cancelled && data.user) {
          setUser(data.user);
          localStorage.setItem('campussync_user', JSON.stringify(data.user));
          refreshTickets(storedToken);
        }
      } catch {
        // Keep cached user if backend temporarily unreachable
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [logout, refreshTickets]);

  const login = useCallback((userData, authToken) => {
    setUser(userData);
    setToken(authToken);
    localStorage.setItem('campussync_token', authToken);
    localStorage.setItem('campussync_user', JSON.stringify(userData));
    refreshTickets(authToken);
  }, [refreshTickets]);

  const demoLogin = useCallback(async (type = 'bansi') => {
    const persona = DEMO_USERS[type] || DEMO_USERS.bansi;
    const res = await fetch(`${API_BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ Email: persona.email, Password: 'password123' })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Demo login failed');
    login(data.user, data.token);
    return data.user;
  }, [login]);

  const addTicket = useCallback((ticket, eventDetails) => {
    const newEntry = {
      ...ticket,
      event: eventDetails || ticket.Event || ticket.event,
      bookedAt: ticket.Booked_at || new Date().toISOString()
    };
    setMyTickets((prev) => [newEntry, ...prev.filter((t) => t.Ticket_code !== ticket.Ticket_code)]);
  }, []);

  return (
    <AuthContext.Provider value={{ user, token, myTickets, login, logout, demoLogin, addTicket, refreshTickets }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
