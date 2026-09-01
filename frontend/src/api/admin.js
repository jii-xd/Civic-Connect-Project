import api, { cleanParams } from './client';

/**
 * GET /api/admin/dashboard
 * -> { totals, byDepartment[], byCategory[], byStatus[], overTime[],
 *      resolutionRate, avgResolutionHours, duplicateStats }
 */
export function dashboard(config = {}) {
  return api.get('/admin/dashboard', config);
}

/** GET /api/admin/complaints -> paginated across every department */
export function listComplaints(
  { status, severity, category, departmentId, sort, q, page, limit } = {},
  config = {},
) {
  return api.get('/admin/complaints', {
    params: cleanParams({ status, severity, category, departmentId, sort, q, page, limit }),
    ...config,
  });
}

/** GET /api/admin/users -> paginated */
export function listUsers({ role, page, limit } = {}, config = {}) {
  return api.get('/admin/users', { params: cleanParams({ role, page, limit }), ...config });
}

/** PATCH /api/admin/users/:id -> { user } */
export function updateUser(id, { role, departmentId, active }) {
  const body = {};
  if (role !== undefined) body.role = role;
  if (departmentId !== undefined) body.departmentId = departmentId;
  if (active !== undefined) body.active = active;
  return api.patch(`/admin/users/${id}`, body);
}

/** GET /api/admin/departments -> { items: [...] } */
export function listDepartments(config = {}) {
  return api.get('/admin/departments', config);
}

/** POST /api/admin/departments -> created department */
export function createDepartment({ name, code, supportedCategories, ...rest }) {
  return api.post('/admin/departments', { name, code, supportedCategories, ...rest });
}

/** PATCH /api/admin/departments/:id -> { department } */
export function updateDepartment(id, patch) {
  return api.patch(`/admin/departments/${id}`, patch);
}

/** PATCH /api/admin/complaints/:id/department -> { complaint } */
export function reassignDepartment(id, { departmentId, reason }) {
  return api.patch(`/admin/complaints/${id}/department`, { departmentId, reason });
}

/** POST /api/admin/complaints/:id/reprocess -> 202 { complaintId } */
export function reprocess(id) {
  return api.post(`/admin/complaints/${id}/reprocess`);
}
