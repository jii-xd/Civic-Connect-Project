import api, { cleanParams } from './client';

/** GET /api/notifications -> paginated + { unreadCount } */
export function listNotifications({ unreadOnly, page, limit } = {}, config = {}) {
  return api.get('/notifications', {
    params: cleanParams({ unreadOnly: unreadOnly || undefined, page, limit }),
    ...config,
  });
}

/** PATCH /api/notifications/:id/read -> { notification } */
export function markRead(id) {
  return api.patch(`/notifications/${id}/read`);
}

/** PATCH /api/notifications/read-all -> { updated } */
export function markAllRead() {
  return api.patch('/notifications/read-all');
}
