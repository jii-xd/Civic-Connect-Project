/**
 * Reverse geocoding via OpenStreetMap Nominatim (free, no key).
 *
 * The public instance allows 1 request per second, so calls are serialised
 * through a minimum-gap queue and short-lived results are cached. Failure is
 * never fatal: callers fall back to showing raw coordinates.
 */

const BASE = (import.meta.env.VITE_NOMINATIM_URL || 'https://nominatim.openstreetmap.org').replace(
  /\/$/,
  '',
);

const MIN_GAP_MS = 1100;
const CACHE_LIMIT = 60;

const cache = new Map();
let lastCallAt = 0;

function cacheKey(lat, lng) {
  return `${lat.toFixed(5)},${lng.toFixed(5)}`;
}

function remember(key, value) {
  if (cache.size >= CACHE_LIMIT) {
    const oldest = cache.keys().next().value;
    cache.delete(oldest);
  }
  cache.set(key, value);
}

/**
 * @returns {Promise<{ label: string, raw?: object } | null>}
 */
export async function reverseGeocode(lat, lng, { signal } = {}) {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  const key = cacheKey(lat, lng);
  if (cache.has(key)) return cache.get(key);

  const wait = Math.max(0, MIN_GAP_MS - (Date.now() - lastCallAt));
  if (wait > 0) await sleep(wait, signal);
  if (signal?.aborted) return null;
  lastCallAt = Date.now();

  const url =
    `${BASE}/reverse?format=jsonv2&zoom=18&addressdetails=1` +
    `&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}`;

  const response = await fetch(url, {
    signal,
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) throw new Error(`Nominatim responded ${response.status}`);
  const body = await response.json();
  const result = { label: buildLabel(body), raw: body };
  remember(key, result);
  return result;
}

/** Compact, Chennai-shaped address line. */
function buildLabel(body) {
  const a = body?.address || {};
  const parts = [
    a.house_number && a.road ? `${a.house_number} ${a.road}` : a.road,
    a.neighbourhood || a.suburb || a.quarter,
    a.city_district || a.city || a.town || a.village,
    a.postcode,
  ].filter(Boolean);
  const unique = parts.filter((part, index) => parts.indexOf(part) === index);
  return unique.length ? unique.join(', ') : body?.display_name || '';
}

function sleep(ms, signal) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    if (signal) {
      signal.addEventListener(
        'abort',
        () => {
          clearTimeout(timer);
          reject(new DOMException('Aborted', 'AbortError'));
        },
        { once: true },
      );
    }
  });
}

/**
 * @param {string} query Address string
 * @returns {Promise<Array<{ latitude: number, longitude: number, address: string, raw: object }>>}
 */
export async function forwardGeocode(query, { signal } = {}) {
  if (!query || typeof query !== 'string' || !query.trim()) return [];

  const key = `fwd:${query.trim().toLowerCase()}`;
  if (cache.has(key)) return cache.get(key);

  const wait = Math.max(0, MIN_GAP_MS - (Date.now() - lastCallAt));
  if (wait > 0) await sleep(wait, signal);
  if (signal?.aborted) return [];
  lastCallAt = Date.now();

  const url = `${BASE}/search?format=jsonv2&q=${encodeURIComponent(query)}&addressdetails=1&limit=5`;

  const response = await fetch(url, {
    signal,
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) throw new Error(`Nominatim responded ${response.status}`);
  const body = await response.json();
  
  if (!Array.isArray(body)) return [];

  const results = body.map((item) => ({
    latitude: Number(item.lat),
    longitude: Number(item.lon),
    address: buildLabel(item),
    raw: item,
  }));

  remember(key, results);
  return results;
}
