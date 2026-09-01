/**
 * Reverse geocoding via Nominatim (OpenStreetMap, free, no key required).
 * Respects the 1 req/s rate limit of the public instance.
 */
import config from '../config/index.js';

const cfg = config();
let lastCallAt = 0;
const MIN_GAP_MS = 1100;

/**
 * Reverse-geocode a lat/lng pair into a human address.
 * @returns {Promise<string>}  e.g. "12 Anna Salai, Triplicane, Chennai, 600005"
 */
export async function reverseGeocode(lat, lng) {
  if (!cfg.geocodingEnabled) return '';
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return '';

  // Rate-limit
  const wait = Math.max(0, MIN_GAP_MS - (Date.now() - lastCallAt));
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastCallAt = Date.now();

  try {
    const url =
      `${cfg.nominatimUrl}/reverse?format=jsonv2&zoom=18&addressdetails=1` +
      `&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}`;

    const response = await fetch(url, {
      headers: {
        'User-Agent': cfg.nominatimUserAgent,
        Accept: 'application/json',
      },
    });

    if (!response.ok) {
      console.warn(`[geocode] Nominatim returned ${response.status}`);
      return '';
    }

    const body = await response.json();
    return buildLabel(body);
  } catch (err) {
    console.warn(`[geocode] Reverse geocoding failed: ${err.message}`);
    return '';
  }
}

function buildLabel(body) {
  const a = body?.address || {};
  const parts = [
    a.house_number && a.road ? `${a.house_number} ${a.road}` : a.road,
    a.neighbourhood || a.suburb || a.quarter,
    a.city_district || a.city || a.town || a.village,
    a.postcode,
  ].filter(Boolean);
  const unique = parts.filter((p, i) => parts.indexOf(p) === i);
  return unique.length ? unique.join(', ') : body?.display_name || '';
}
