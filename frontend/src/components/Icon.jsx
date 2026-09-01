/**
 * The product's whole icon set, drawn as a compact shape table.
 *
 * Each entry is a list of shapes: a string is a path `d`, `{ c: [cx, cy, r] }`
 * is a circle, `{ r: [x, y, w, h, rx] }` is a rect. Everything is stroked in
 * `currentColor` on a 24-unit grid, so icons inherit type colour and never need
 * an external icon dependency.
 */

const SHAPES = {
  /* ---- navigation & chrome ---- */
  home: ['M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z'],
  map: ['M9 3 3 5.5v15.5L9 18l6 3 6-2.5V3L15 6 9 3z', 'M9 3v15', 'M15 6v15'],
  'map-pin': ['M12 21.5s7-6.6 7-11.5a7 7 0 1 0-14 0c0 4.9 7 11.5 7 11.5z', { c: [12, 10, 2.6] }],
  plus: ['M12 5v14', 'M5 12h14'],
  list: ['M8 6h13', 'M8 12h13', 'M8 18h13', 'M3.6 6h.01', 'M3.6 12h.01', 'M3.6 18h.01'],
  bell: ['M18 9.5a6 6 0 1 0-12 0c0 4.8-2 6.5-2 6.5h16s-2-1.7-2-6.5z', 'M10.2 19.8a2.2 2.2 0 0 0 3.6 0'],
  user: [{ c: [12, 8, 3.6] }, 'M5.5 20.5a6.5 6.5 0 0 1 13 0'],
  users: [
    { c: [9.2, 8, 3.2] },
    'M2.8 20.5a6.4 6.4 0 0 1 12.8 0',
    'M16.4 5.2a3.2 3.2 0 0 1 0 6.4',
    'M17.6 14.4a5.6 5.6 0 0 1 3.9 6.1',
  ],
  search: [{ c: [11, 11, 7] }, 'M20.5 20.5 16 16'],
  filter: ['M4 5.5h16l-6.3 7.6V19l-3.4-1.8v-4.1z'],
  check: ['M20 6.5 9.2 17.3 4 12.1'],
  'check-circle': [{ c: [12, 12, 9] }, 'M8.4 12.3l2.6 2.5 4.6-5.1'],
  x: ['M6.2 6.2 17.8 17.8', 'M17.8 6.2 6.2 17.8'],
  alert: [{ c: [12, 12, 9] }, 'M12 7.8v5.4', 'M12 16.4h.01'],
  'alert-triangle': [
    'M10.3 4.4 2.7 17.6A1.6 1.6 0 0 0 4.1 20h15.8a1.6 1.6 0 0 0 1.4-2.4L13.7 4.4a2 2 0 0 0-3.4 0z',
    'M12 9.4v4.2',
    'M12 16.9h.01',
  ],
  info: [{ c: [12, 12, 9] }, 'M12 11.2v5', 'M12 7.8h.01'],
  'chevron-down': ['M6.5 9.5 12 15l5.5-5.5'],
  'chevron-up': ['M6.5 14.5 12 9l5.5 5.5'],
  'chevron-left': ['M14.5 6.5 8 12l6.5 5.5'],
  'chevron-right': ['M9.5 6.5 16 12l-6.5 5.5'],
  'arrow-right': ['M4 12h15', 'M13 6l6 6-6 6'],
  'arrow-left': ['M20 12H5', 'M11 18l-6-6 6-6'],
  'arrow-up': ['M12 20V5', 'M6 11l6-6 6 6'],
  menu: ['M4 7h16', 'M4 12h16', 'M4 17h16'],
  logout: ['M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3', 'M10 16l-4-4 4-4', 'M6 12h9'],
  gear: [
    { c: [12, 12, 3.2] },
    'M12 3v2.4',
    'M12 18.6V21',
    'M4.6 7.5l2.1 1.2',
    'M17.3 15.3l2.1 1.2',
    'M4.6 16.5l2.1-1.2',
    'M17.3 8.7l2.1-1.2',
  ],
  grid: [
    { r: [3.5, 3.5, 7, 7, 1.6] },
    { r: [13.5, 3.5, 7, 7, 1.6] },
    { r: [3.5, 13.5, 7, 7, 1.6] },
    { r: [13.5, 13.5, 7, 7, 1.6] },
  ],
  chart: ['M4 20V4', 'M4 20h16', 'M8.5 20v-5.5', 'M13 20v-9', 'M17.5 20v-3.5'],
  pie: [{ c: [12, 12, 8.2] }, 'M12 3.8V12h8.2'],
  layers: ['M12 3 3.5 7.6 12 12.2l8.5-4.6L12 3z', 'M3.5 12.4 12 17l8.5-4.6', 'M3.5 16.8 12 21.4l8.5-4.6'],
  crosshair: [{ c: [12, 12, 8.2] }, 'M12 2.4v3.2', 'M12 18.4v3.2', 'M2.4 12h3.2', 'M18.4 12h3.2'],
  refresh: ['M3.6 12a8.4 8.4 0 0 1 14.3-6', 'M20.4 12a8.4 8.4 0 0 1-14.3 6', 'M18.4 3v3.4H15', 'M5.6 21v-3.4H9'],
  external: ['M14 4h6v6', 'M20 4l-8.5 8.5', 'M18 13.5V18a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4.5'],
  clock: [{ c: [12, 12, 9] }, 'M12 7.2V12l3.4 2.1'],
  calendar: [{ r: [3.5, 5, 17, 16, 2] }, 'M3.5 10h17', 'M8 3v4', 'M16 3v4'],
  message: ['M4 5h16a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-8.6L6 20v-4H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z'],
  send: ['M21 4 3 11l7.2 2.6L13 21z', 'M10.2 13.6 21 4'],
  camera: [
    'M4 8.5h2.8L8.3 6h7.4l1.5 2.5H20a1 1 0 0 1 1 1V18a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9.5a1 1 0 0 1 1-1z',
    { c: [12, 13.2, 3.4] },
  ],
  image: [{ r: [3.5, 5, 17, 14, 2] }, { c: [9, 10, 1.7] }, 'M4.5 18l4.6-4.6 3.9 3.9 3-3 4 4'],
  mic: ['M12 3.6a3 3 0 0 1 3 3v4.6a3 3 0 0 1-6 0V6.6a3 3 0 0 1 3-3z', 'M5.8 11a6.2 6.2 0 0 0 12.4 0', 'M12 17.4V21', 'M8.6 21h6.8'],
  play: ['M8 5.6 18.4 12 8 18.4z'],
  pause: ['M9.2 5.2v13.6', 'M14.8 5.2v13.6'],
  stop: [{ r: [6.4, 6.4, 11.2, 11.2, 2] }],
  trash: ['M4 7h16', 'M9.6 7V4.8h4.8V7', 'M6.6 7l.8 12.2a1 1 0 0 0 1 .9h7.2a1 1 0 0 0 1-.9L17.4 7', 'M10.2 11v5.4', 'M13.8 11v5.4'],
  upload: ['M12 16.4V4', 'M7 9l5-5 5 5', 'M4 16.4V19a1.6 1.6 0 0 0 1.6 1.6h12.8A1.6 1.6 0 0 0 20 19v-2.6'],
  download: ['M12 4v12.4', 'M7 11.4l5 5 5-5', 'M4 20.4h16'],
  sparkles: [
    'M12 3l1.7 4.5L18.2 9l-4.5 1.6L12 15.2l-1.7-4.6L5.8 9l4.5-1.5z',
    'M18.2 15l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z',
  ],
  route: [{ c: [6, 5.5, 2.5] }, { c: [18, 18.5, 2.5] }, 'M6 8v2.5a4 4 0 0 0 4 4h4a4 4 0 0 1 4 4v-1'],
  copy: [{ r: [9, 9, 11, 11, 2] }, 'M15 5.5H6.5a1.5 1.5 0 0 0-1.5 1.5V15'],
  shield: ['M12 3.2l7.2 3v5.4c0 4.6-3 8-7.2 9.4-4.2-1.4-7.2-4.8-7.2-9.4V6.2z', 'M9.2 12.2l2.2 2.2 4.2-4.4'],
  eye: ['M2.6 12S6.4 6 12 6s9.4 6 9.4 6-3.8 6-9.4 6-9.4-6-9.4-6z', { c: [12, 12, 3] }],
  wrench: [
    'M15.4 3.4a4.9 4.9 0 0 0-4.3 7.4L4.4 17.5a2.2 2.2 0 0 0 3.1 3.1l6.7-6.7a4.9 4.9 0 0 0 6.4-6.2l-2.9 2.9-2.9-2.9 2.9-2.9a4.9 4.9 0 0 0-2.3-1.4z',
  ],
  archive: [{ r: [3.5, 4.8, 17, 4, 1.2] }, 'M5.4 8.8V19a1.4 1.4 0 0 0 1.4 1.4h10.4A1.4 1.4 0 0 0 18.6 19V8.8', 'M10 13h4'],
  tag: ['M11.4 3.4H5.6A2.2 2.2 0 0 0 3.4 5.6v5.8L12.6 20.6l8-8z', { c: [7.6, 7.6, 1.5] }],
  dots: [{ c: [5.2, 12, 1.6] }, { c: [12, 12, 1.6] }, { c: [18.8, 12, 1.6] }],
  support: ['M12 3.8 19.5 11.5H15.2V20.2H8.8V11.5H4.5z'],
  target: [{ c: [12, 12, 8.6] }, { c: [12, 12, 4.6] }, { c: [12, 12, 1.4] }],
  sort: ['M8 4.4v15.2', 'M4.6 8 8 4.4 11.4 8', 'M16 19.6V4.4', 'M12.6 16 16 19.6 19.4 16'],
  edit: ['M4 20h4.2l10-10-4.2-4.2L4 15.8z', 'M13.4 6.6l4 4'],
  lock: [{ r: [5, 11, 14, 9.4, 2.2] }, 'M8.4 11V8.2a3.6 3.6 0 0 1 7.2 0V11'],
  mail: [{ r: [3.4, 5, 17.2, 14, 2] }, 'M3.8 7.2 12 13l8.2-5.8'],
  phone: ['M6 3.4h3l2 5-2.6 1.6a11.4 11.4 0 0 0 5.6 5.6L15.6 13l5 2v3a2 2 0 0 1-2 2A15.6 15.6 0 0 1 4 5.4a2 2 0 0 1 2-2z'],
  flag: ['M6 21V4h11.4l-1.6 4.2 1.6 4.2H6'],
  wifi: ['M4 9.4a12.4 12.4 0 0 1 16 0', 'M7 12.8a8 8 0 0 1 10 0', 'M9.8 16.2a4.2 4.2 0 0 1 4.4 0', 'M12 19.4h.01'],
  'wifi-off': ['M4 9.4a12.4 12.4 0 0 1 5-2.9', 'M14.6 6.4a12.4 12.4 0 0 1 5.4 3', 'M9 14a5 5 0 0 1 5.4-.6', 'M12 19.4h.01', 'M3 3l18 18'],
  spinner: ['M12 3a9 9 0 1 0 9 9'],

  /* ---- category glyphs ---- */
  road: ['M6.4 21 9 3', 'M17.6 21 15 3', 'M12 5.2v3', 'M12 11v3', 'M12 16.8v3'],
  trash_bin: ['M4.4 8h15.2', 'M6 8l1 12.2a1 1 0 0 0 1 .8h8a1 1 0 0 0 1-.8L18 8', 'M9.4 8V5h5.2v3'],
  drain: [{ r: [4, 6, 16, 12, 2] }, 'M8.4 6v12', 'M12 6v12', 'M15.6 6v12'],
  sewage: [{ c: [12, 14, 6.6] }, 'M12 3.4v3.8', 'M9 14h6', 'M12 11v6'],
  droplet: ['M12 3.4S18 10 18 13.8A6 6 0 0 1 6 13.8C6 10 12 3.4 12 3.4z'],
  lamp: ['M9.6 18.4h4.8', 'M10.4 21h3.2', 'M12 3.4a6 6 0 0 0-3.5 10.9c.6.5 1 1.3 1 2.1h5c0-.8.4-1.6 1-2.1A6 6 0 0 0 12 3.4z'],
  bolt: ['M13.4 2.4 5.6 14h5.4l-1 7.6L18.4 10h-5.6z'],
  signal: [{ r: [8, 3, 8, 15, 3.4] }, { c: [12, 7, 1.5] }, { c: [12, 11, 1.5] }, { c: [12, 15, 1.5] }, 'M12 18v3'],
  building: [
    'M4 21V5.8a1 1 0 0 1 1-1h8.2a1 1 0 0 1 1 1V21',
    'M14.2 10.4H19a1 1 0 0 1 1 1V21',
    'M7.2 8.6h4',
    'M7.2 12.6h4',
    'M7.2 16.6h4',
    'M16.6 14.4h1',
    'M16.6 18h1',
  ],
  smog: ['M4.6 15h12.6a3.1 3.1 0 1 0-1.2-6A5.2 5.2 0 0 0 6.2 9.8 3.1 3.1 0 0 0 4.6 15z', 'M6 18.6h12'],
  bus: [{ r: [4, 4.6, 16, 12.4, 2.2] }, 'M4 11h16', { c: [8, 19.6, 1.5] }, { c: [16, 19.6, 1.5] }, 'M7.4 8h3.2'],
  food: ['M6.6 3v7.6a2.8 2.8 0 0 0 5.6 0V3', 'M9.4 10.4V21', 'M17.4 3c-1.5 2-1.5 5.2 0 7.2V21'],
};

/** Category enum -> glyph name (garbage uses the bin, not the delete icon). */
const CATEGORY_GLYPH_ALIAS = { trash: 'trash_bin' };

export function hasIcon(name) {
  return Boolean(SHAPES[CATEGORY_GLYPH_ALIAS[name] || name]);
}

/**
 * @param {object} props
 * @param {string} props.name   key from the shape table
 * @param {number} [props.size] pixel size, default 20
 * @param {number} [props.strokeWidth]
 * @param {string} [props.className]
 * @param {string} [props.title] when set the icon is exposed to assistive tech
 */
export default function Icon({ name, size = 20, strokeWidth = 1.7, className = '', title, ...rest }) {
  const shapes = SHAPES[CATEGORY_GLYPH_ALIAS[name] || name];
  if (!shapes) return null;

  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : 'true'}
      aria-label={title || undefined}
      focusable="false"
      {...rest}
    >
      {title ? <title>{title}</title> : null}
      {shapes.map((shape, index) => {
        if (typeof shape === 'string') return <path key={index} d={shape} />;
        if (shape.c) return <circle key={index} cx={shape.c[0]} cy={shape.c[1]} r={shape.c[2]} />;
        return (
          <rect
            key={index}
            x={shape.r[0]}
            y={shape.r[1]}
            width={shape.r[2]}
            height={shape.r[3]}
            rx={shape.r[4] ?? 0}
          />
        );
      })}
    </svg>
  );
}

export { Icon };
