import api, { cleanParams, newIdempotencyKey } from './client';

/**
 * POST /api/complaints (multipart)
 * Returns 202 { complaintId, status: "PROCESSING", room } immediately — the AI
 * pipeline then streams `complaint:progress` into the returned room.
 *
 * @param {object} input
 * @param {string} input.title
 * @param {string} input.description
 * @param {number} input.latitude
 * @param {number} input.longitude
 * @param {string} [input.address]
 * @param {File}   [input.image]
 * @param {File}   [input.audio]
 * @param {boolean} [input.forceCreate] file anyway after a POSSIBLE duplicate
 * @param {string} [input.idempotencyKey] reuse to retry safely; omit for a new report
 */
export function createComplaint(input, { onUploadProgress } = {}) {
  const form = new FormData();
  form.append('title', input.title);
  form.append('description', input.description);
  form.append('latitude', String(input.latitude));
  form.append('longitude', String(input.longitude));
  if (input.address) form.append('address', input.address);
  if (input.image) form.append('image', input.image, input.image.name || 'photo.jpg');
  if (input.audio) form.append('audio', input.audio, input.audio.name || 'voice-note.webm');
  if (input.forceCreate) form.append('forceCreate', 'true');

  return api.post('/complaints', form, {
    headers: { 'Idempotency-Key': input.idempotencyKey || newIdempotencyKey() },
    timeout: 120000,
    onUploadProgress,
  });
}

/** POST /api/complaints/check-duplicate -> { band, finalScore, candidates[] } */
export function checkDuplicate(
  { title, description, latitude, longitude, category },
  config = {},
) {
  return api.post(
    '/complaints/check-duplicate',
    cleanParams({ title, description, latitude, longitude, category }),
    config,
  );
}

/** GET /api/complaints/nearby -> paginated, each item carries distanceMeters */
export function nearby(
  { lat, lng, radius, category, status, severity, days, page, limit } = {},
  config = {},
) {
  return api.get('/complaints/nearby', {
    params: cleanParams({ lat, lng, radius, category, status, severity, days, page, limit }),
    ...config,
  });
}

/** GET /api/complaints/search -> paginated, each item carries relevanceScore */
export function search({ q, page, limit } = {}, config = {}) {
  return api.get('/complaints/search', { params: cleanParams({ q, page, limit }), ...config });
}

/** GET /api/complaints/my -> paginated */
export function myComplaints({ status, page, limit } = {}, config = {}) {
  return api.get('/complaints/my', { params: cleanParams({ status, page, limit }), ...config });
}

/** GET /api/complaints/:id -> { complaint, statusHistory[], hasUpvoted, commentCount } */
export function getComplaint(id, config = {}) {
  return api.get(`/complaints/${id}`, config);
}

/** GET /api/complaints/:id/status -> { status, processing } — pipeline poll fallback */
export function getProcessingStatus(id, config = {}) {
  return api.get(`/complaints/${id}/status`, { timeout: 10000, ...config });
}
