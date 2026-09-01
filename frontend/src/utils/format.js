import { format, formatDistanceToNowStrict, isValid, parseISO } from 'date-fns';

import {
  CATEGORY_META,
  DEPARTMENT_NAME_BY_CODE,
  DEPARTMENT_SHORT_BY_CODE,
  SEVERITY_META,
  STATUS_META,
} from './constants';

/* ------------------------------------------------------------ enum labels */

/** SEWAGE_OVERFLOW -> "Sewage overflow" */
export function titleFromEnum(value) {
  if (!value) return '';
  return String(value)
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/^./, (c) => c.toUpperCase());
}

export function statusLabel(status) {
  return STATUS_META[status]?.label || titleFromEnum(status);
}

export function statusBlurb(status) {
  return STATUS_META[status]?.blurb || '';
}

export function statusHex(status) {
  return STATUS_META[status]?.hex || '#6E7C79';
}

export function severityLabel(severity) {
  return SEVERITY_META[severity]?.label || titleFromEnum(severity);
}

export function severityHex(severity) {
  return SEVERITY_META[severity]?.hex || '#6E7C79';
}

export function severityRank(severity) {
  return SEVERITY_META[severity]?.rank || 0;
}

export function categoryLabel(category) {
  return CATEGORY_META[category]?.label || titleFromEnum(category);
}

export function categoryIconName(category) {
  return CATEGORY_META[category]?.icon || 'dots';
}

export function categoryHex(category) {
  return CATEGORY_META[category]?.hex || '#6E7C79';
}

export function subcategoryLabel(subcategory) {
  return titleFromEnum(subcategory);
}

/** Accepts a department object, a code, or nothing. */
export function departmentLabel(department) {
  if (!department) return 'Unassigned';
  if (typeof department === 'string') {
    return DEPARTMENT_NAME_BY_CODE[department] || titleFromEnum(department);
  }
  return department.name || DEPARTMENT_NAME_BY_CODE[department.code] || 'Unassigned';
}

export function departmentShortLabel(department) {
  if (!department) return 'Unassigned';
  const code = typeof department === 'string' ? department : department.code;
  if (code && DEPARTMENT_SHORT_BY_CODE[code]) return DEPARTMENT_SHORT_BY_CODE[code];
  if (typeof department === 'string') return titleFromEnum(department);
  return department.name || 'Unassigned';
}

export function roleLabel(role) {
  return titleFromEnum(role);
}

/* ------------------------------------------------------------------ dates */

export function toDate(value) {
  if (!value) return null;
  if (value instanceof Date) return isValid(value) ? value : null;
  const parsed = typeof value === 'string' ? parseISO(value) : new Date(value);
  return isValid(parsed) ? parsed : null;
}

/** "4 min ago", "3 days ago", "just now" */
export function relativeTime(value) {
  const date = toDate(value);
  if (!date) return '';
  const seconds = (Date.now() - date.getTime()) / 1000;
  if (seconds >= 0 && seconds < 45) return 'just now';
  const distance = formatDistanceToNowStrict(date, { roundingMethod: 'floor' });
  return seconds < 0 ? `in ${distance}` : `${distance} ago`;
}

/** "12 Aug 2026" */
export function shortDate(value) {
  const date = toDate(value);
  return date ? format(date, 'd MMM yyyy') : '';
}

/** "12 Aug 2026, 4:05 pm" */
export function dateTime(value) {
  const date = toDate(value);
  return date ? format(date, "d MMM yyyy, h:mm aaa") : '';
}

/** "4:05 pm" */
export function timeOnly(value) {
  const date = toDate(value);
  return date ? format(date, 'h:mm aaa') : '';
}

/** Axis label for the admin over-time chart. */
export function chartDateLabel(value) {
  const date = toDate(value);
  return date ? format(date, 'd MMM') : String(value ?? '');
}

/* -------------------------------------------------------------- distances */

/** 84 -> "84 m", 1420 -> "1.4 km" */
export function formatDistance(meters) {
  if (meters === null || meters === undefined || Number.isNaN(Number(meters))) return '';
  const m = Number(meters);
  if (m < 1000) return `${Math.round(m)} m`;
  if (m < 10000) return `${(m / 1000).toFixed(1)} km`;
  return `${Math.round(m / 1000)} km`;
}

/** 500 -> "500 m", 5000 -> "5 km" */
export function formatRadius(meters) {
  const m = Number(meters);
  return m >= 1000 ? `${m / 1000} km` : `${m} m`;
}

/* --------------------------------------------------------------- numbers */

/** Pipeline stage timings: 842 -> "842 ms", 4120 -> "4.1 s" */
export function formatMs(ms) {
  if (ms === null || ms === undefined || Number.isNaN(Number(ms))) return '';
  const value = Number(ms);
  if (value < 1000) return `${Math.round(value)} ms`;
  if (value < 60000) return `${(value / 1000).toFixed(1)} s`;
  const minutes = Math.floor(value / 60000);
  const seconds = Math.round((value % 60000) / 1000);
  return `${minutes}m ${seconds}s`;
}

/** Average resolution time in hours -> "18 hrs" / "2.3 days" */
export function formatHours(hours) {
  if (hours === null || hours === undefined || Number.isNaN(Number(hours))) return '—';
  const h = Number(hours);
  if (h < 1) return `${Math.round(h * 60)} min`;
  if (h < 48) return `${h < 10 ? h.toFixed(1) : Math.round(h)} hrs`;
  return `${(h / 24).toFixed(1)} days`;
}

/** 0.8642 -> "86%" */
export function percent(value, digits = 0) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '—';
  const n = Number(value);
  const ratio = n > 1 ? n / 100 : n;
  return `${(ratio * 100).toFixed(digits)}%`;
}

/** Confidence and similarity scores are always in [0,1] per the contract. */
export function scorePercent(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '—';
  return `${Math.round(Math.max(0, Math.min(1, Number(value))) * 100)}%`;
}

export function compactNumber(value) {
  const n = Number(value || 0);
  if (n < 1000) return String(n);
  if (n < 1000000) return `${(n / 1000).toFixed(n < 10000 ? 1 : 0)}k`;
  return `${(n / 1000000).toFixed(1)}M`;
}

export function pluralize(count, singular, plural) {
  const n = Number(count || 0);
  return `${n} ${n === 1 ? singular : plural || `${singular}s`}`;
}

/* ----------------------------------------------------------------- text */

export function truncate(text, max = 140) {
  if (!text) return '';
  const value = String(text).trim();
  return value.length <= max ? value : `${value.slice(0, max - 1).trimEnd()}…`;
}

export function initials(name) {
  if (!name) return '?';
  return String(name)
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase();
}

/** Bytes -> "2.4 MB" */
export function formatBytes(bytes) {
  const b = Number(bytes || 0);
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(0)} KB`;
  return `${(b / (1024 * 1024)).toFixed(1)} MB`;
}

/** Seconds -> "1:07" for audio duration readouts. */
export function formatClock(seconds) {
  const total = Math.max(0, Math.floor(Number(seconds) || 0));
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

/** 13.0827 -> "13.0827" fixed to 5 decimals for coordinate readouts. */
export function formatCoord(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n.toFixed(5) : '—';
}

/* ---------------------------------------------------------------- media */

/**
 * Resolve an upload URL. The API may return an absolute URL (PUBLIC_UPLOAD_BASE
 * / MinIO) or a path like `/uploads/x.jpg`. Relative paths are joined to
 * VITE_API_URL so they work behind the dev proxy and in production.
 */
export function mediaUrl(url) {
  if (!url) return '';
  const value = String(url);
  if (/^(https?:|blob:|data:)/i.test(value)) return value;
  const base = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
  return `${base}${value.startsWith('/') ? '' : '/'}${value}`;
}
