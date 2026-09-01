/**
 * Mirrors CONTRACT.md sections 1-3 exactly. If the contract changes, change
 * this file in the same commit. Nothing here may be invented locally.
 */

/* -------------------------------------------------------------- 1. ENUMS */

export const ROLES = { CITIZEN: 'CITIZEN', OFFICER: 'OFFICER', ADMIN: 'ADMIN' };
export const ROLE_LIST = ['CITIZEN', 'OFFICER', 'ADMIN'];

export const STATUS = {
  PROCESSING: 'PROCESSING',
  SUBMITTED: 'SUBMITTED',
  ACKNOWLEDGED: 'ACKNOWLEDGED',
  IN_PROGRESS: 'IN_PROGRESS',
  RESOLVED: 'RESOLVED',
  CLOSED: 'CLOSED',
  MERGED: 'MERGED',
  FAILED: 'FAILED',
};

export const STATUS_LIST = [
  'PROCESSING',
  'SUBMITTED',
  'ACKNOWLEDGED',
  'IN_PROGRESS',
  'RESOLVED',
  'CLOSED',
  'MERGED',
  'FAILED',
];

/** Statuses a citizen or officer can meaningfully filter a public list by. */
export const PUBLIC_STATUS_LIST = [
  'SUBMITTED',
  'ACKNOWLEDGED',
  'IN_PROGRESS',
  'RESOLVED',
  'CLOSED',
];

/**
 * Presentation for each lifecycle state. `hex` drives map pins and charts;
 * the class strings drive badges — written as literals so Tailwind's scanner
 * keeps them in the build.
 */
export const STATUS_META = {
  PROCESSING: {
    label: 'Processing',
    blurb: 'The AI pipeline is still working on this report.',
    hex: '#7C5CD6',
    badge: 'bg-status-processing/10 text-status-processing',
    dot: 'bg-status-processing',
    bar: 'bg-status-processing',
  },
  SUBMITTED: {
    label: 'Submitted',
    blurb: 'Filed and waiting for the department to pick it up.',
    hex: '#D98A0B',
    badge: 'bg-status-submitted/10 text-status-submitted',
    dot: 'bg-status-submitted',
    bar: 'bg-status-submitted',
  },
  ACKNOWLEDGED: {
    label: 'Acknowledged',
    blurb: 'An officer has seen it and accepted it.',
    hex: '#2E6BB8',
    badge: 'bg-status-acknowledged/10 text-status-acknowledged',
    dot: 'bg-status-acknowledged',
    bar: 'bg-status-acknowledged',
  },
  IN_PROGRESS: {
    label: 'In progress',
    blurb: 'Work is underway on the ground.',
    hex: '#0E7490',
    badge: 'bg-status-progress/10 text-status-progress',
    dot: 'bg-status-progress',
    bar: 'bg-status-progress',
  },
  RESOLVED: {
    label: 'Resolved',
    blurb: 'The department reported the issue as fixed.',
    hex: '#157F4A',
    badge: 'bg-status-resolved/10 text-status-resolved',
    dot: 'bg-status-resolved',
    bar: 'bg-status-resolved',
  },
  CLOSED: {
    label: 'Closed',
    blurb: 'No further action will be taken on this report.',
    hex: '#5B6B6A',
    badge: 'bg-status-closed/10 text-status-closed',
    dot: 'bg-status-closed',
    bar: 'bg-status-closed',
  },
  MERGED: {
    label: 'Merged',
    blurb: 'Folded into an earlier report of the same issue.',
    hex: '#6B5E8A',
    badge: 'bg-status-merged/10 text-status-merged',
    dot: 'bg-status-merged',
    bar: 'bg-status-merged',
  },
  FAILED: {
    label: 'Failed',
    blurb: 'Processing failed. An administrator can retry it.',
    hex: '#B4232A',
    badge: 'bg-status-failed/10 text-status-failed',
    dot: 'bg-status-failed',
    bar: 'bg-status-failed',
  },
};

export const SEVERITY_LIST = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
export const URGENCY_LIST = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];

export const SEVERITY_META = {
  LOW: {
    label: 'Low',
    hex: '#157F4A',
    badge: 'bg-severity-low/10 text-severity-low',
    dot: 'bg-severity-low',
    rank: 1,
  },
  MEDIUM: {
    label: 'Medium',
    hex: '#D98A0B',
    badge: 'bg-severity-medium/10 text-severity-medium',
    dot: 'bg-severity-medium',
    rank: 2,
  },
  HIGH: {
    label: 'High',
    hex: '#C1440E',
    badge: 'bg-severity-high/10 text-severity-high',
    dot: 'bg-severity-high',
    rank: 3,
  },
  CRITICAL: {
    label: 'Critical',
    hex: '#A21125',
    badge: 'bg-severity-critical/10 text-severity-critical',
    dot: 'bg-severity-critical',
    rank: 4,
  },
};

export const DUPLICATE_BANDS = { DUPLICATE: 'DUPLICATE', POSSIBLE: 'POSSIBLE', NEW: 'NEW' };

export const CLASSIFICATION_STATE = { PENDING: 'PENDING', DONE: 'DONE', FAILED: 'FAILED' };

/** CONTRACT.md section 1 — allowed status transitions (officer/admin). */
export const ALLOWED_TRANSITIONS = {
  SUBMITTED: ['ACKNOWLEDGED', 'CLOSED'],
  ACKNOWLEDGED: ['IN_PROGRESS', 'CLOSED'],
  IN_PROGRESS: ['RESOLVED', 'CLOSED'],
  RESOLVED: ['CLOSED', 'IN_PROGRESS'],
  CLOSED: [],
  PROCESSING: [],
  MERGED: [],
  FAILED: [],
};

/** Copy for the officer action bar, keyed by the target status. */
export const STATUS_ACTIONS = {
  ACKNOWLEDGED: {
    label: 'Acknowledge',
    running: 'Acknowledging',
    icon: 'eye',
    tone: 'outline',
    prompt: 'Confirm your department has seen this report and accepts it.',
  },
  IN_PROGRESS: {
    label: 'Start work',
    running: 'Starting work',
    icon: 'wrench',
    tone: 'primary',
    prompt: 'Tell the reporter that crews are now working on this issue.',
  },
  RESOLVED: {
    label: 'Mark resolved',
    running: 'Marking resolved',
    icon: 'check',
    tone: 'accent',
    prompt: 'Attach a photo of the completed work so the reporter can see it.',
  },
  CLOSED: {
    label: 'Close report',
    running: 'Closing',
    icon: 'archive',
    tone: 'outline',
    prompt: 'Closing is final. Say why, so the reporter understands the decision.',
  },
};

/* ---------------------------------------------- 2. CATEGORY TAXONOMY */

export const CATEGORIES = {
  ROAD_DAMAGE: [
    'POTHOLE',
    'CRACKED_ROAD',
    'DAMAGED_FOOTPATH',
    'ROAD_SUBSIDENCE',
    'MISSING_MANHOLE_COVER',
  ],
  GARBAGE: ['OVERFLOWING_BIN', 'UNCOLLECTED_GARBAGE', 'ILLEGAL_DUMPING', 'DEAD_ANIMAL'],
  DRAINAGE: ['BLOCKED_STORMWATER_DRAIN', 'WATERLOGGING', 'BROKEN_DRAIN_COVER'],
  SEWAGE: ['SEWAGE_OVERFLOW', 'SEWAGE_LEAK', 'BLOCKED_SEWER_LINE'],
  WATER_SUPPLY: ['NO_WATER_SUPPLY', 'WATER_LEAK', 'CONTAMINATED_WATER', 'BURST_PIPELINE'],
  STREETLIGHT: ['LIGHT_NOT_WORKING', 'LIGHT_ALWAYS_ON', 'DAMAGED_LIGHT_POLE'],
  ELECTRICITY: ['POWER_OUTAGE', 'HANGING_WIRE', 'TRANSFORMER_ISSUE', 'ELECTRIC_POLE_DAMAGE'],
  TRAFFIC: ['SIGNAL_NOT_WORKING', 'MISSING_SIGNAGE', 'ILLEGAL_PARKING', 'ROAD_OBSTRUCTION'],
  PUBLIC_INFRASTRUCTURE: [
    'DAMAGED_BUS_SHELTER',
    'DAMAGED_PARK',
    'BROKEN_PUBLIC_TOILET',
    'DAMAGED_BRIDGE',
  ],
  POLLUTION: ['AIR_POLLUTION', 'WATER_POLLUTION', 'NOISE_POLLUTION', 'INDUSTRIAL_WASTE'],
  PUBLIC_TRANSPORT: ['BUS_ISSUE', 'METRO_ISSUE', 'RAILWAY_ISSUE'],
  FOOD_SAFETY: ['UNHYGIENIC_FOOD_STALL', 'ADULTERATION'],
  OTHER: ['OTHER'],
};

export const CATEGORY_LIST = Object.keys(CATEGORIES);

export const CATEGORY_META = {
  ROAD_DAMAGE: { label: 'Road damage', icon: 'road', hex: '#8C5A2B' },
  GARBAGE: { label: 'Garbage', icon: 'trash', hex: '#6B7B2E' },
  DRAINAGE: { label: 'Drainage', icon: 'drain', hex: '#0E7490' },
  SEWAGE: { label: 'Sewage', icon: 'sewage', hex: '#7A5C2E' },
  WATER_SUPPLY: { label: 'Water supply', icon: 'droplet', hex: '#1D6FA5' },
  STREETLIGHT: { label: 'Streetlight', icon: 'lamp', hex: '#C47F0F' },
  ELECTRICITY: { label: 'Electricity', icon: 'bolt', hex: '#A15C00' },
  TRAFFIC: { label: 'Traffic', icon: 'signal', hex: '#B4232A' },
  PUBLIC_INFRASTRUCTURE: { label: 'Public infrastructure', icon: 'building', hex: '#5B6B6A' },
  POLLUTION: { label: 'Pollution', icon: 'smog', hex: '#6B5E8A' },
  PUBLIC_TRANSPORT: { label: 'Public transport', icon: 'bus', hex: '#0B5C54' },
  FOOD_SAFETY: { label: 'Food safety', icon: 'food', hex: '#A21125' },
  OTHER: { label: 'Other', icon: 'dots', hex: '#6E7C79' },
};

/* --------------------------------------------------- 3. DEPARTMENTS (16) */

export const DEPARTMENTS = [
  { code: 'GCC_GENERAL', name: 'Greater Chennai Corporation - General', short: 'GCC General' },
  { code: 'GCC_ELECTRICAL', name: 'GCC Electrical Wing', short: 'GCC Electrical' },
  { code: 'GCC_SWD', name: 'GCC Stormwater Drain Department', short: 'GCC Stormwater' },
  { code: 'GCC_WORKS', name: 'GCC Works & Bridges Department', short: 'GCC Works' },
  { code: 'CMWSSB', name: 'Chennai Metro Water Supply & Sewerage Board', short: 'Metro Water' },
  { code: 'TN_HIGHWAYS', name: 'Tamil Nadu Highways Department', short: 'TN Highways' },
  { code: 'TANGEDCO', name: 'Tamil Nadu Generation & Distribution Corporation', short: 'TANGEDCO' },
  { code: 'CMDA', name: 'Chennai Metropolitan Development Authority', short: 'CMDA' },
  { code: 'WRD', name: 'Water Resources Department', short: 'Water Resources' },
  { code: 'GCTP', name: 'Greater Chennai Traffic Police', short: 'Traffic Police' },
  { code: 'TNPCB', name: 'Tamil Nadu Pollution Control Board', short: 'TNPCB' },
  { code: 'TN_FOOD_SAFETY', name: 'Tamil Nadu Food Safety Department', short: 'Food Safety' },
  { code: 'MTC', name: 'Metropolitan Transport Corporation', short: 'MTC' },
  { code: 'CMRL', name: 'Chennai Metro Rail Limited', short: 'Chennai Metro' },
  { code: 'SOUTHERN_RAIL', name: 'Southern Railway', short: 'Southern Railway' },
  { code: 'TN_PWD', name: 'Tamil Nadu Public Works Department', short: 'TN PWD' },
];

/** GCC_GENERAL is the fallback for unroutable / unclassified complaints. */
export const FALLBACK_DEPARTMENT_CODE = 'GCC_GENERAL';

export const DEPARTMENT_NAME_BY_CODE = DEPARTMENTS.reduce((acc, d) => {
  acc[d.code] = d.name;
  return acc;
}, {});

export const DEPARTMENT_SHORT_BY_CODE = DEPARTMENTS.reduce((acc, d) => {
  acc[d.code] = d.short;
  return acc;
}, {});

/* ------------------------------------- 5. PIPELINE STAGES (socket order) */

/**
 * The six stages of `complaint:progress`, in the order the worker emits them.
 * `verb` is the present-tense line shown while the stage runs.
 */
export const PIPELINE_STAGES = [
  {
    key: 'transcription',
    label: 'Voice note',
    verb: 'Listening to your recording',
    blurb: 'Turning what you said into text.',
    icon: 'mic',
  },
  {
    key: 'classification',
    label: 'Classification',
    verb: 'Reading the report',
    blurb: 'Matching it to a civic category and severity.',
    icon: 'tag',
  },
  {
    key: 'embedding',
    label: 'Search index',
    verb: 'Indexing for search',
    blurb: 'Building the fingerprint that makes this findable.',
    icon: 'layers',
  },
  {
    key: 'duplicate',
    label: 'Duplicate check',
    verb: 'Checking nearby reports',
    blurb: 'Comparing against everything filed within 100 m.',
    icon: 'copy',
  },
  {
    key: 'routing',
    label: 'Routing',
    verb: 'Finding the right department',
    blurb: 'Picking the authority that owns this kind of issue.',
    icon: 'route',
  },
  {
    key: 'persist',
    label: 'Filed',
    verb: 'Filing the report',
    blurb: 'Writing it to the public record.',
    icon: 'archive',
  },
];

export const PIPELINE_STAGE_KEYS = PIPELINE_STAGES.map((s) => s.key);
export const TOTAL_STAGES = PIPELINE_STAGES.length;

/* ------------------------------------------------------ socket + rooms */

export const SOCKET_EVENTS = {
  PROGRESS: 'complaint:progress',
  SUBMITTED: 'complaint:submitted',
  DUPLICATE_FOUND: 'complaint:duplicateFound',
  FAILED: 'complaint:failed',
  CREATED: 'complaint:created',
  STATUS_CHANGED: 'complaint:statusChanged',
  RESOLVED: 'complaint:resolved',
  SUPPORTED: 'complaint:supported',
  COMMENT_NEW: 'comment:new',
  COMMENT_TYPING: 'comment:typing',
  NOTIFICATION_NEW: 'notification:new',
  PRESENCE_UPDATE: 'presence:update',
  METRICS_UPDATE: 'metrics:update',
};

export const ROOMS = {
  user: (userId) => `user:${userId}`,
  complaint: (complaintId) => `complaint:${complaintId}`,
  department: (deptId) => `department:${deptId}`,
  locality: (localityId) => `locality:${localityId}`,
  adminMetrics: 'admin:metrics',
};

/** City-wide locality room used by the community feed (see .env.example). */
export const LOCALITY_ROOM = import.meta.env.VITE_LOCALITY_ROOM || 'locality:chennai';

/* ------------------------------------------------------- map + filters */

/** Chennai, Fort St. George / Marina reference point. */
export const CHENNAI_CENTER = { latitude: 13.0827, longitude: 80.2707 };

export const TILE_URL =
  import.meta.env.VITE_TILE_URL || 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';

export const TILE_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

export const RADIUS_OPTIONS = [
  { value: 500, label: '500 m' },
  { value: 1000, label: '1 km' },
  { value: 2000, label: '2 km' },
  { value: 5000, label: '5 km' },
  { value: 10000, label: '10 km' },
];

export const DAYS_OPTIONS = [
  { value: 1, label: 'Today' },
  { value: 7, label: 'Last 7 days' },
  { value: 30, label: 'Last 30 days' },
  { value: 90, label: 'Last 3 months' },
  { value: 365, label: 'Last year' },
];

export const OFFICER_SORT_OPTIONS = [
  { value: '-createdAt', label: 'Newest first' },
  { value: 'createdAt', label: 'Oldest first' },
  { value: '-severity', label: 'Most severe' },
  { value: '-supportCount', label: 'Most supported' },
  { value: '-updatedAt', label: 'Recently updated' },
];

/* -------------------------------------------------------------- uploads */

export const MAX_IMAGE_MB = Number(import.meta.env.VITE_MAX_IMAGE_MB || 8);
export const MAX_AUDIO_MB = Number(import.meta.env.VITE_MAX_AUDIO_MB || 15);
export const ACCEPTED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const ACCEPTED_IMAGE_ACCEPT = '.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp';

/* --------------------------------------------------------------- charts */

/** Ordered, high-contrast sequence for recharts categorical series. */
export const CHART_COLORS = [
  '#0B5C54',
  '#E39A1E',
  '#2E6BB8',
  '#A21125',
  '#6B5E8A',
  '#0E7490',
  '#8C5A2B',
  '#157F4A',
  '#C1440E',
  '#5B6B6A',
  '#3F857C',
  '#C47F0F',
  '#1D6FA5',
];
