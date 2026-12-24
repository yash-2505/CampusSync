export const API_BASE = 'http://localhost:5000';

export async function apiFetch(path, options = {}) {
  const token = localStorage.getItem('campussync_token');
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {})
  };

  if (token && !token.startsWith('demo_token')) {
    headers.Authorization = `Bearer ${token}`;
  }

  return fetch(`${API_BASE}${path}`, {
    ...options,
    headers
  });
}
