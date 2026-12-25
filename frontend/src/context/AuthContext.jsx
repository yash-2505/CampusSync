import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import {
  apiFetch,
  setSessionTokens,
  clearSessionTokens,
  refreshSessionRequest,
  ensureFreshToken
} from '../lib/api';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [myTickets, setMyTickets] = useState([]);

  // Clear legacy demo localStorage keys from older builds if present
  useEffect(() => {
    try {
      localStorage.removeItem('campussync_token');
      localStorage.removeItem('campussync_user');
      localStorage.removeItem('campussync_tickets');
    } catch {
      // Ignore storage access errors
    }
  }, []);

  const refreshTickets = useCallback(async () => {
    try {
      const res = await apiFetch('/api/events/my-tickets');
      if (res.ok) {
        const rows = await res.json();
        const normalized = rows.map((t) => ({
          ...t,
          event: t.Event || t.event,
          bookedAt: t.Booked_at
        }));
        setMyTickets(normalized);
      } else if (res.status === 401 || res.status === 403) {
        setMyTickets([]);
      }
    } catch (err) {
      console.error('Failed to sync tickets:', err);
    }
  }, []);

  const clearLocalSession = useCallback(() => {
    clearSessionTokens();
    setUser(null);
    setMyTickets([]);
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' }, false);
    } catch {
      // Always clear local memory state even if network fails
    } finally {
      clearLocalSession();
    }
  }, [clearLocalSession]);

  const logoutAll = useCallback(async () => {
    try {
      await apiFetch('/api/auth/logout-all', { method: 'POST' }, false);
    } finally {
      clearLocalSession();
    }
  }, [clearLocalSession]);

  const applyAuthenticatedSession = useCallback((userData, accessToken, csrfToken = null) => {
    setSessionTokens(accessToken, csrfToken);
    setUser(userData);
    if (userData?.role === 'Student') {
      refreshTickets();
    } else {
      setMyTickets([]);
    }
  }, [refreshTickets]);

  const login = useCallback((userData, accessToken, csrfToken = null) => {
    applyAuthenticatedSession(userData, accessToken, csrfToken);
  }, [applyAuthenticatedSession]);

  const updateUser = useCallback((userData) => {
    setUser(userData);
  }, []);

  const addTicket = useCallback((ticket, eventDetails) => {
    const newEntry = {
      ...ticket,
      event: eventDetails || ticket.Event || ticket.event,
      bookedAt: ticket.Booked_at || new Date().toISOString()
    };
    setMyTickets((prev) => [newEntry, ...prev.filter((t) => t.Ticket_code !== ticket.Ticket_code)]);
  }, []);

  // Hydrate session once on boot using HttpOnly refresh cookie
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const refreshed = await refreshSessionRequest();
        if (!cancelled && refreshed?.user && refreshed?.accessToken) {
          setUser(refreshed.user);
          if (refreshed.user.role === 'Student') {
            refreshTickets();
          }
        }
      } finally {
        if (!cancelled) setAuthLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [refreshTickets]);

  return (
    <AuthContext.Provider
      value={{
        user,
        authLoading,
        myTickets,
        login,
        logout,
        logoutAll,
        updateUser,
        ensureFreshToken,
        addTicket,
        refreshTickets
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
