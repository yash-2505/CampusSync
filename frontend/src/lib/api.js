const configuredBase = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');
if (!configuredBase && import.meta.env.PROD) {
  console.error('VITE_API_URL is not configured for production builds.');
}

export const API_BASE = configuredBase || 'http://localhost:5000';

// Session credentials stay strictly in JS memory — NEVER stored in localStorage.
let accessTokenMemory = null;
let csrfTokenMemory = null;
let inflightRefresh = null;

export function getAccessToken() {
  return accessTokenMemory;
}

export function setSessionTokens(accessToken, csrfToken = null) {
  accessTokenMemory = accessToken || null;
  if (csrfToken !== undefined) {
    csrfTokenMemory = csrfToken || null;
  }
}

export function clearSessionTokens() {
  accessTokenMemory = null;
  csrfTokenMemory = null;
}

export async function refreshSessionRequest() {
  if (inflightRefresh) return inflightRefresh;

  inflightRefresh = (async () => {
    try {
      const headers = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'CampusSync'
      };
      if (csrfTokenMemory) {
        headers['X-CSRF-Token'] = csrfTokenMemory;
      }

      const res = await fetch(`${API_BASE}/api/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers
      });

      if (!res.ok) {
        clearSessionTokens();
        return null;
      }

      const data = await res.json();
      if (data.accessToken) {
        setSessionTokens(data.accessToken, data.csrfToken || null);
      }
      return data;
    } catch {
      return null;
    } finally {
      inflightRefresh = null;
    }
  })();

  return inflightRefresh;
}

export async function ensureFreshToken() {
  if (accessTokenMemory) {
    try {
      const payload = JSON.parse(atob(accessTokenMemory.split('.')[1]));
      if (payload?.exp && payload.exp * 1000 - Date.now() > 30_000) {
        return accessTokenMemory;
      }
    } catch {
      // Malformed token — refresh below
    }
  }
  const refreshed = await refreshSessionRequest();
  return refreshed?.accessToken || null;
}

const NO_RETRY_PATHS = [
  '/api/auth/login',
  '/api/auth/register',
  '/api/auth/cancel-registration',
  '/api/auth/verify-email',
  '/api/auth/resend-verification',
  '/api/auth/forgot-password',
  '/api/auth/reset-password',
  '/api/auth/refresh',
  '/api/auth/logout'
];

export async function apiFetch(path, options = {}, retryOn401 = true) {
  const headers = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'CampusSync',
    ...(options.headers || {})
  };

  if (accessTokenMemory && !headers.Authorization) {
    headers.Authorization = `Bearer ${accessTokenMemory}`;
  }
  if (csrfTokenMemory && !headers['X-CSRF-Token']) {
    headers['X-CSRF-Token'] = csrfTokenMemory;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    credentials: 'include',
    headers
  });

  if (res.status === 401 && retryOn401 && !NO_RETRY_PATHS.some((p) => path.startsWith(p))) {
    const refreshed = await refreshSessionRequest();
    if (refreshed?.accessToken) {
      return apiFetch(path, options, false);
    }
  }

  return res;
}
