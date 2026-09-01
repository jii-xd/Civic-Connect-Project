import axios from 'axios';

export const TOKEN_KEY = 'cc_token';
export const UNAUTHORIZED_EVENT = 'civicconnect:unauthorized';

/** Origin of the Node API. Empty in development so the Vite proxy handles it. */
export const API_ORIGIN = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

/* ------------------------------------------------------------ token store */

export function getToken() {
  try {
    return window.localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(token) {
  try {
    if (token) window.localStorage.setItem(TOKEN_KEY, token);
    else window.localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* storage unavailable (private mode) — the session stays in memory only */
  }
}

export function clearToken() {
  setToken(null);
}

/* ---------------------------------------------------------------- errors */

/** Normalised error shape for every failed request. */
export class ApiError extends Error {
  constructor(message, { status, code, details, url } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status ?? 0;
    this.code = code || 'UNKNOWN';
    this.details = details;
    this.url = url;
  }
}

const AUTH_FREE_PATHS = ['/auth/login', '/auth/register'];

/* ------------------------------------------------------------- instance */

const api = axios.create({
  baseURL: `${API_ORIGIN}/api`,
  timeout: 30000,
  headers: { Accept: 'application/json' },
});

api.interceptors.request.use((config) => {
  const token = getToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  // Let the browser set the multipart boundary itself.
  if (config.data instanceof FormData) delete config.headers['Content-Type'];
  return config;
});

api.interceptors.response.use(
  /**
   * Unwrap the `{ success, data }` envelope from CONTRACT.md section 4 so every
   * caller receives `data` directly. Paginated endpoints therefore resolve to
   * `{ items, page, limit, total, hasMore }`.
   */
  (response) => {
    const body = response.data;
    if (body && typeof body === 'object' && 'success' in body) {
      return body.success ? (body.data ?? null) : Promise.reject(toApiError(response));
    }
    return body;
  },
  (error) => {
    if (axios.isCancel?.(error) || error.code === 'ERR_CANCELED') {
      return Promise.reject(new ApiError('Request cancelled', { code: 'CANCELLED' }));
    }

    const status = error.response?.status;
    const url = error.config?.url || '';
    const isAuthAttempt = AUTH_FREE_PATHS.some((path) => url.includes(path));

    if (status === 401 && !isAuthAttempt) {
      clearToken();
      window.dispatchEvent(new CustomEvent(UNAUTHORIZED_EVENT));
      const onLoginScreen = /\/(login|register)$/.test(window.location.pathname);
      if (!onLoginScreen) {
        const next = encodeURIComponent(window.location.pathname + window.location.search);
        window.location.assign(`/login?next=${next}`);
      }
    }

    return Promise.reject(toApiError(error.response, error));
  },
);

function toApiError(response, cause) {
  const payload = response?.data?.error;
  const status = response?.status;
  const fallback =
    status === 0 || status === undefined
      ? 'Cannot reach the CivicConnect service. Check your connection and try again.'
      : 'Something went wrong on our side. Try again in a moment.';
  return new ApiError(payload?.message || cause?.message || fallback, {
    status,
    code: payload?.code,
    details: payload?.details,
    url: response?.config?.url || cause?.config?.url,
  });
}

/* --------------------------------------------------------------- helpers */

/** Drop empty values so we never send `?status=&category=` to the API. */
export function cleanParams(params = {}) {
  return Object.entries(params).reduce((acc, [key, value]) => {
    if (value === undefined || value === null || value === '') return acc;
    if (Array.isArray(value) && value.length === 0) return acc;
    acc[key] = value;
    return acc;
  }, {});
}

/** RFC4122 v4 id for the `Idempotency-Key` header on complaint submission. */
export function newIdempotencyKey() {
  if (window.crypto?.randomUUID) return window.crypto.randomUUID();
  const bytes = new Uint8Array(16);
  window.crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** GET /health lives outside /api. */
export async function fetchHealth() {
  const response = await axios.get(`${API_ORIGIN}/health`, { timeout: 8000 });
  const body = response.data;
  return body && typeof body === 'object' && 'success' in body ? body.data : body;
}

export default api;
