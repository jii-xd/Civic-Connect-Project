import L from 'leaflet';

/* --------------------------------------------------------------------------
 * Vite bundles Leaflet's CSS but not the image paths baked into it, so the
 * default marker silently 404s. Import the assets so Rollup fingerprints them
 * and point Leaflet's default icon at the resulting URLs. Required, not
 * optional — without this every default marker renders as a broken image.
 * -------------------------------------------------------------------------- */
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';

let patched = false;

export function ensureLeafletIcons() {
  if (patched) return;
  delete L.Icon.Default.prototype._getIconUrl;
  L.Icon.Default.mergeOptions({
    iconUrl: markerIcon,
    iconRetinaUrl: markerIcon2x,
    shadowUrl: markerShadow,
    iconSize: [25, 41],
    iconAnchor: [12, 41],
    popupAnchor: [1, -34],
    shadowSize: [41, 41],
  });
  patched = true;
}

ensureLeafletIcons();

/* --------------------------------------------------------------------------
 * Product markers. Rather than tinting the stock PNG we draw pins as divIcons
 * so a pin's colour is always the status colour from constants.js.
 * -------------------------------------------------------------------------- */

const PIN_PATH =
  'M14 1.6c-5.3 0-9.6 4.2-9.6 9.4 0 6.9 8.2 15.1 9.1 16 .3.3.7.3 1 0 .9-.9 9.1-9.1 9.1-16 0-5.2-4.3-9.4-9.6-9.4z';

/**
 * A teardrop pin in the given colour, optionally carrying a glyph.
 * @param {object} options
 * @param {string} options.color   fill colour (a status or category hex)
 * @param {string} [options.glyph] short text drawn inside the pin head
 * @param {boolean} [options.active] draw an emphasis ring
 * @param {boolean} [options.animate] play the drop-in animation
 */
export function pinIcon({ color = '#0B5C54', glyph = '', active = false, animate = false } = {}) {
  const size = active ? [34, 46] : [28, 40];
  const html = `
    <span class="block ${animate ? 'cc-pin-drop' : ''}" aria-hidden="true">
      <svg width="${size[0]}" height="${size[1]}" viewBox="0 0 28 40" fill="none"
           xmlns="http://www.w3.org/2000/svg">
        <ellipse cx="14" cy="37" rx="5.5" ry="2.2" fill="rgba(14,28,26,0.22)"/>
        <path d="${PIN_PATH}" fill="${color}" stroke="#FFFFFF" stroke-width="2"/>
        ${
          glyph
            ? `<text x="14" y="14.6" text-anchor="middle" font-family="'IBM Plex Mono', monospace"
                 font-size="9" font-weight="600" fill="#FFFFFF">${escapeXml(glyph)}</text>`
            : '<circle cx="14" cy="11" r="3.4" fill="#FFFFFF" fill-opacity="0.92"/>'
        }
      </svg>
    </span>`;

  return L.divIcon({
    className: `cc-pin${active ? ' cc-pin-active' : ''}`,
    html,
    iconSize: size,
    iconAnchor: [size[0] / 2, size[1] - 3],
    popupAnchor: [0, -(size[1] - 10)],
  });
}

/** Pulsing dot for the reporter's own position. */
export function userLocationIcon() {
  return L.divIcon({
    className: 'cc-pin',
    html: `
      <span class="relative block h-4 w-4" aria-hidden="true">
        <span class="absolute inset-0 animate-ping rounded-full bg-teal-400 opacity-60"></span>
        <span class="absolute inset-0 rounded-full border-2 border-white bg-teal-500 shadow"></span>
      </span>`,
    iconSize: [16, 16],
    iconAnchor: [8, 8],
  });
}

/** Crosshair marker used by LocationPicker while dragging. */
export function pickerIcon() {
  return L.divIcon({
    className: 'cc-pin',
    html: `
      <span class="block cc-pin-drop" aria-hidden="true">
        <svg width="34" height="46" viewBox="0 0 28 40" fill="none" xmlns="http://www.w3.org/2000/svg">
          <ellipse cx="14" cy="37" rx="6" ry="2.4" fill="rgba(14,28,26,0.26)"/>
          <path d="${PIN_PATH}" fill="#E39A1E" stroke="#073B36" stroke-width="2.2"/>
          <circle cx="14" cy="11" r="4.4" fill="#073B36"/>
          <circle cx="14" cy="11" r="1.7" fill="#E39A1E"/>
        </svg>
      </span>`,
    iconSize: [34, 46],
    iconAnchor: [17, 43],
    popupAnchor: [0, -38],
  });
}

/** Small numbered pin for ranked search results. */
export function rankIcon(rank, color) {
  return pinIcon({ color, glyph: String(rank) });
}

function escapeXml(value) {
  return String(value).replace(/[<>&"']/g, (char) => {
    switch (char) {
      case '<':
        return '&lt;';
      case '>':
        return '&gt;';
      case '&':
        return '&amp;';
      case '"':
        return '&quot;';
      default:
        return '&apos;';
    }
  });
}

export { L };
