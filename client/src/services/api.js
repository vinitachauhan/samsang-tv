import axios from 'axios';

const BASE_URL = import.meta.env.VITE_API_URL || '/api';

// Access token lives only in memory (not localStorage) so XSS can't read it from storage.
// The refresh token is an httpOnly cookie the browser sends to /api/auth/refresh.
let accessToken = null;
let onSessionExpired = () => {};
let onMaintenance = () => {};
export const setMaintenanceHandler = (fn) => { onMaintenance = fn; };

export const setAccessToken = (t) => { accessToken = t; };
export const getAccessToken = () => accessToken;
export const API_BASE_URL = BASE_URL;
// File uploads can skip the Vercel proxy (body-size / duration limits) and go straight to the API host.
// They authenticate with the Bearer token, so no cookie is needed cross-site.
export const UPLOAD_OPTS = import.meta.env.VITE_UPLOAD_URL ? { baseURL: import.meta.env.VITE_UPLOAD_URL } : {};
// Active profile → server applies that profile's parental controls
let profileId = null;
export const setProfileHeader = (id) => { profileId = id; };

export const setSessionExpiredHandler = (fn) => { onSessionExpired = fn; };

// X-Requested-With: required by the API's CSRF guard on cookie endpoints (forces a CORS preflight)
export const api = axios.create({ baseURL: BASE_URL, withCredentials: true, timeout: 15000, headers: { 'X-Requested-With': 'XMLHttpRequest' } });

api.interceptors.request.use((config) => {
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
  if (accessToken && profileId) config.headers['X-Profile-Id'] = profileId;
  return config;
});

// One shared refresh request, even if many calls fail with 401 at the same time.
let refreshing = null;
export function refreshSession() {
  refreshing ??= axios
    .post(`${BASE_URL}/auth/refresh`, null, { withCredentials: true, headers: { 'X-Requested-With': 'XMLHttpRequest' } })
    .then((r) => {
      setAccessToken(r.data.data.accessToken);
      return r.data.data;
    })
    .finally(() => { refreshing = null; });
  return refreshing;
}

api.interceptors.response.use(
  (res) => res,
  async (error) => {
    const original = error.config;
    const code = error.response?.data?.code;
    if (error.response?.status === 503 && code === 'MAINTENANCE') onMaintenance(error.response.data.message);
    if (error.response?.status === 401 && code === 'TOKEN_EXPIRED' && !original._retried) {
      original._retried = true;
      try {
        await refreshSession();
        return api(original);
      } catch (refreshErr) {
        setAccessToken(null);
        onSessionExpired();
        return Promise.reject(refreshErr);
      }
    }
    return Promise.reject(error);
  },
);

// Turns any API error into a user-friendly message (first field error if validation failed).
export function errorMessage(err, fallback = 'Something went wrong. Please try again.') {
  const data = err?.response?.data;
  if (data?.details) {
    const first = Object.values(data.details).flat()[0];
    if (first) return first;
  }
  if (data?.message) return data.message;
  if (err?.code === 'ERR_NETWORK') return 'Could not connect to the server. Check your connection or the server.';
  return fallback;
}

export const getHealth = () => api.get('/health').then((r) => r.data.data);
