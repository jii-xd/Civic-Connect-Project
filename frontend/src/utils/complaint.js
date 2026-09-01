/**
 * Field accessors for complaint documents.
 *
 * CONTRACT.md fixes the enums, endpoints and socket payload envelopes but not
 * every field name inside a complaint document, and Mongo documents arrive as
 * either `id` or `_id` depending on the serializer. Everything that reads a
 * complaint goes through these accessors so a shape difference is a one-line
 * fix here instead of a hunt through pages.
 */

export function complaintId(complaint) {
  if (!complaint) return '';
  return String(complaint.id || complaint._id || complaint.complaintId || '');
}

export function entityId(entity) {
  if (!entity) return '';
  if (typeof entity === 'string') return entity;
  return String(entity.id || entity._id || '');
}

/** GeoJSON is [lng, lat]; we return map-friendly { lat, lng }. */
export function latLngOf(source) {
  if (!source) return null;
  const coords = source.location?.coordinates || source.coordinates;
  if (Array.isArray(coords) && coords.length >= 2) {
    const lng = Number(coords[0]);
    const lat = Number(coords[1]);
    if (Number.isFinite(lat) && Number.isFinite(lng)) return { lat, lng };
  }
  const lat = Number(source.latitude ?? source.lat ?? source.location?.latitude);
  const lng = Number(source.longitude ?? source.lng ?? source.location?.longitude);
  if (Number.isFinite(lat) && Number.isFinite(lng)) return { lat, lng };
  return null;
}

/** Leaflet wants a [lat, lng] tuple. */
export function latLngTuple(source) {
  const point = latLngOf(source);
  return point ? [point.lat, point.lng] : null;
}

export function addressOf(complaint) {
  return complaint?.address || complaint?.location?.address || '';
}

export function statusOf(complaint) {
  return complaint?.status || 'PROCESSING';
}

export function categoryOf(complaint) {
  return complaint?.category || complaint?.classification?.category || 'OTHER';
}

export function subcategoryOf(complaint) {
  return complaint?.subcategory || complaint?.classification?.subcategory || '';
}

export function severityOf(complaint) {
  return complaint?.severity || complaint?.classification?.severity || 'MEDIUM';
}

export function urgencyOf(complaint) {
  return complaint?.urgency || complaint?.classification?.urgency || '';
}

/** Normalised { id, name, code } for whichever department shape arrives. */
export function departmentOf(complaint) {
  const raw = complaint?.department || complaint?.assignedDepartment || complaint?.departmentId;
  if (!raw) return null;
  if (typeof raw === 'string') return { id: raw, name: '', code: '' };
  return { id: entityId(raw), name: raw.name || '', code: raw.code || '' };
}

/** Routing explanation produced by the pipeline's routing stage. */
export function routingOf(complaint) {
  const routing = complaint?.routing || complaint?.assignment || {};
  return {
    reason: routing.reason || complaint?.routingReason || '',
    confidence: firstNumber(routing.confidence, complaint?.routingConfidence),
    rule: routing.rule || routing.matchedBy || '',
    department: routing.department || departmentOf(complaint),
  };
}

export function classificationOf(complaint) {
  const c = complaint?.classification || {};
  return {
    state: c.state || complaint?.classificationState || 'PENDING',
    category: categoryOf(complaint),
    subcategory: subcategoryOf(complaint),
    severity: severityOf(complaint),
    urgency: urgencyOf(complaint),
    confidence: firstNumber(c.confidence, complaint?.classificationConfidence),
    model: c.model || '',
    labels: Array.isArray(c.labels) ? c.labels : [],
  };
}

/** Officer-facing AI summary of the report. */
export function summaryOf(complaint) {
  return (
    complaint?.aiSummary || complaint?.summary || complaint?.classification?.summary || ''
  );
}

export function imageUrlOf(complaint) {
  return (
    complaint?.imageUrl ||
    complaint?.image?.url ||
    (Array.isArray(complaint?.images) ? complaint.images[0]?.url || complaint.images[0] : '') ||
    ''
  );
}

/** Photos attached by officers when moving the report forward. */
export function resolutionImagesOf(complaint) {
  const list = complaint?.resolutionImages || complaint?.resolutionImageUrls || [];
  if (!Array.isArray(list)) return [];
  return list.map((item) => (typeof item === 'string' ? item : item?.url)).filter(Boolean);
}

export function audioUrlOf(complaint) {
  return complaint?.audioUrl || complaint?.audio?.url || '';
}

export function transcriptOf(complaint) {
  return complaint?.transcript || complaint?.audio?.transcript || '';
}

export function reporterOf(complaint) {
  const raw = complaint?.reporter || complaint?.user || complaint?.createdBy;
  if (!raw || typeof raw === 'string') return null;
  return { id: entityId(raw), name: raw.name || 'Resident', email: raw.email || '' };
}

export function supportCountOf(complaint) {
  return Number(complaint?.supportCount ?? complaint?.upvoteCount ?? 0);
}

export function commentCountOf(complaint) {
  return Number(complaint?.commentCount ?? 0);
}

export function distanceOf(complaint) {
  const value = complaint?.distanceMeters;
  return Number.isFinite(Number(value)) ? Number(value) : null;
}

export function isOwnedBy(complaint, user) {
  const reporter = reporterOf(complaint);
  const userId = entityId(user);
  if (!userId) return false;
  if (reporter?.id) return reporter.id === userId;
  const raw = complaint?.reporter || complaint?.user || complaint?.createdBy;
  return typeof raw === 'string' ? raw === userId : false;
}

/** A one-line headline for a complaint, falling back to its classification. */
export function headlineOf(complaint, categoryLabelFn) {
  if (complaint?.title) return complaint.title;
  const label = categoryLabelFn ? categoryLabelFn(categoryOf(complaint)) : categoryOf(complaint);
  return label;
}

/** Replace a complaint inside a list, matched on id. */
export function replaceById(list, next) {
  const id = complaintId(next);
  if (!id) return list;
  let found = false;
  const merged = list.map((item) => {
    if (complaintId(item) !== id) return item;
    found = true;
    return { ...item, ...next };
  });
  return found ? merged : list;
}

/** Shallow-patch one complaint in a list without touching the others. */
export function patchById(list, id, patch) {
  const target = String(id);
  return list.map((item) =>
    complaintId(item) === target ? { ...item, ...(typeof patch === 'function' ? patch(item) : patch) } : item,
  );
}

function firstNumber(...values) {
  for (const value of values) {
    const n = Number(value);
    if (Number.isFinite(n)) return n;
  }
  return null;
}
