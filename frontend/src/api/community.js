import api, { cleanParams } from './client';

/** POST /api/complaints/:id/upvote -> { supportCount, hasUpvoted: true } */
export function addSupport(complaintId) {
  return api.post(`/complaints/${complaintId}/upvote`);
}

/** DELETE /api/complaints/:id/upvote -> { supportCount, hasUpvoted: false } */
export function removeSupport(complaintId) {
  return api.delete(`/complaints/${complaintId}/upvote`);
}

/** GET /api/complaints/:id/comments -> paginated */
export function listComments(complaintId, { page, limit } = {}, config = {}) {
  return api.get(`/complaints/${complaintId}/comments`, {
    params: cleanParams({ page, limit }),
    ...config,
  });
}

/** POST /api/complaints/:id/comments -> { comment } */
export function postComment(complaintId, text) {
  return api.post(`/complaints/${complaintId}/comments`, { text });
}
