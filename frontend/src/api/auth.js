import api from './client';

/** POST /api/auth/register -> { token, user } */
export function register({ name, email, password, phone }) {
  return api.post('/auth/register', { name, email, password, phone: phone || undefined });
}

/** POST /api/auth/login -> { token, user } */
export function login({ email, password }) {
  return api.post('/auth/login', { email, password });
}

/** GET /api/auth/me -> { user } */
export function me() {
  return api.get('/auth/me');
}
