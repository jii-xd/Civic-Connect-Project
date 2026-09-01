import api, { cleanParams } from './client';

/**
 * GET /api/officer/dashboard
 * -> { counts: { total, new, acknowledged, inProgress, resolved, closed, highPriority }, recent[] }
 */
export function dashboard(config = {}) {
  return api.get('/officer/dashboard', config);
}

/** GET /api/officer/complaints -> paginated (scoped to the officer's department) */
export function listComplaints(
  { status, severity, category, sort, page, limit } = {},
  config = {},
) {
  return api.get('/officer/complaints', {
    params: cleanParams({ status, severity, category, sort, page, limit }),
    ...config,
  });
}

/** GET /api/officer/complaints/:id -> complaint detail + duplicates[] */
export function getComplaint(id, config = {}) {
  return api.get(`/officer/complaints/${id}`, config);
}

/**
 * PATCH /api/officer/complaints/:id/status
 * Sent as multipart when a resolution photo is attached, JSON otherwise.
 * -> { complaint, statusHistory[] }
 */
export function updateStatus(id, { status, remark, image }) {
  if (image) {
    const form = new FormData();
    form.append('status', status);
    if (remark) form.append('remark', remark);
    form.append('image', image, image.name || 'resolution.jpg');
    return api.patch(`/officer/complaints/${id}/status`, form, { timeout: 120000 });
  }
  return api.patch(`/officer/complaints/${id}/status`, cleanParams({ status, remark }));
}
