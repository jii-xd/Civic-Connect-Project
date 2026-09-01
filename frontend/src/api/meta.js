import api, { fetchHealth } from './client';

/**
 * GET /api/meta/taxonomy
 * -> { categories: { CATEGORY: [SUBCATEGORY, ...] }, severities, statuses }
 *
 * constants.js already mirrors the contract, so this is used to confirm the
 * client and API agree rather than to populate the UI.
 */
export function taxonomy(config = {}) {
  return api.get('/meta/taxonomy', config);
}

/** GET /health -> { status, mongo, queue, ml } */
export function health() {
  return fetchHealth();
}
