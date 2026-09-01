import api from './client';

/** GET /api/departments -> { items: [...] } */
export function listDepartments(config = {}) {
  return api.get('/departments', config);
}

/** GET /api/departments/:id -> { department } */
export function getDepartment(id, config = {}) {
  return api.get(`/departments/${id}`, config);
}
