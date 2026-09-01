import { useEffect, useMemo, useRef } from 'react';
import { Circle, MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet';
import { useNavigate } from 'react-router-dom';

import CategoryIcon from './CategoryIcon';
import Icon from './Icon';
import StatusBadge from './StatusBadge';
import { cn } from '../utils/cn';
import {
  CHENNAI_CENTER,
  PUBLIC_STATUS_LIST,
  STATUS_META,
  TILE_ATTRIBUTION,
  TILE_URL,
} from '../utils/constants';
import { pinIcon, userLocationIcon } from '../utils/leaflet';
import {
  categoryOf,
  complaintId,
  distanceOf,
  latLngTuple,
  statusOf,
  supportCountOf,
} from '../utils/complaint';
import { categoryLabel, formatDistance, relativeTime, statusHex, truncate } from '../utils/format';

/* ------------------------------------------------------------ map helpers */

/** Follow the `center` prop without remounting the map. */
function Recenter({ center, zoom }) {
  const map = useMap();
  const last = useRef('');

  useEffect(() => {
    if (!center) return;
    const key = `${center[0].toFixed(5)},${center[1].toFixed(5)},${zoom}`;
    if (key === last.current) return;
    last.current = key;
    map.setView(center, zoom, { animate: true, duration: 0.6 });
  }, [map, center, zoom]);

  return null;
}

/** Frame every marker once a new set of points arrives. */
function FitBounds({ points, enabled, padding = 0.22 }) {
  const map = useMap();
  const signature = points.map((p) => p.join(',')).join('|');
  const last = useRef('');

  useEffect(() => {
    if (!enabled || points.length === 0 || signature === last.current) return;
    last.current = signature;
    if (points.length === 1) {
      map.setView(points[0], Math.max(map.getZoom(), 16), { animate: true });
      return;
    }
    map.fitBounds(points, { padding: [40, 40], maxZoom: 17 });
    // `padding` is part of the call above; kept in deps so callers can tune it.
  }, [map, enabled, signature, points, padding]);

  return null;
}

/**
 * Leaflet measures its container once. When the map lives inside a panel that
 * is toggled or resized, it must be told to re-measure or half the tiles stay
 * grey.
 */
function KeepMeasured() {
  const map = useMap();

  useEffect(() => {
    const container = map.getContainer();
    const refresh = () => map.invalidateSize({ animate: false });
    const observer = new ResizeObserver(refresh);
    observer.observe(container);
    const timer = setTimeout(refresh, 220);

    return () => {
      clearTimeout(timer);
      observer.disconnect();
    };
  }, [map]);

  return null;
}

/* ---------------------------------------------------------------- markers */

function ComplaintPopup({ complaint, onOpen }) {
  const category = categoryOf(complaint);
  const status = statusOf(complaint);
  const distance = distanceOf(complaint);

  return (
    <div className="w-full p-3">
      <div className="flex items-start gap-2.5">
        <CategoryIcon category={category} size="sm" />
        <div className="min-w-0 flex-1">
          <p className="text-[0.68rem] font-semibold uppercase tracking-wide text-stone-500">
            {categoryLabel(category)}
          </p>
          <p className="mt-0.5 line-clamp-2 text-[0.86rem] font-semibold leading-snug text-ink">
            {complaint.title || categoryLabel(category)}
          </p>
        </div>
      </div>

      {complaint.description ? (
        <p className="mt-2 text-[0.78rem] leading-relaxed text-stone-600">
          {truncate(complaint.description, 108)}
        </p>
      ) : null}

      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
        <StatusBadge status={status} size="sm" />
        {distance !== null ? (
          <span className="data inline-flex items-center gap-1 rounded-full bg-stone-100 px-1.5 py-0.5 text-stone-600">
            <Icon name="map-pin" size={10} />
            {formatDistance(distance)}
          </span>
        ) : null}
        {supportCountOf(complaint) > 0 ? (
          <span className="data inline-flex items-center gap-1 rounded-full bg-stone-100 px-1.5 py-0.5 text-stone-600">
            <Icon name="support" size={10} />
            {supportCountOf(complaint)}
          </span>
        ) : null}
      </div>

      <div className="mt-2.5 flex items-center justify-between gap-2">
        <span className="data text-stone-400">{relativeTime(complaint.createdAt)}</span>
        <button type="button" onClick={onOpen} className="btn btn-primary btn-sm">
          Open report
          <Icon name="arrow-right" size={13} />
        </button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------- map */

/**
 * OpenStreetMap view of a set of complaints. Pins are coloured by status using
 * the same hues as the badges, so the map and the list read as one system.
 *
 * @param {object} props
 * @param {Array} [props.complaints]
 * @param {{latitude:number,longitude:number}} [props.center]
 * @param {number} [props.zoom]
 * @param {{latitude:number,longitude:number}} [props.userPosition]
 * @param {number} [props.radiusMeters] draws the search radius ring
 * @param {string} [props.activeId]     pin drawn larger
 * @param {(complaint:object)=>void} [props.onSelect] overrides navigation
 * @param {string} [props.detailBase]   route prefix for "Open report"
 */
export default function ComplaintMap({
  complaints = [],
  center,
  zoom = 14,
  userPosition,
  radiusMeters,
  activeId,
  onSelect,
  detailBase = '/complaints',
  fitToMarkers = false,
  interactive = true,
  showLegend = false,
  className = 'h-72',
  ariaLabel = 'Map of reported issues',
}) {
  const navigate = useNavigate();

  const markers = useMemo(
    () =>
      complaints
        .map((complaint) => ({ complaint, position: latLngTuple(complaint) }))
        .filter((entry) => entry.position),
    [complaints],
  );

  const resolvedCenter = useMemo(() => {
    if (center?.latitude != null && center?.longitude != null) {
      return [Number(center.latitude), Number(center.longitude)];
    }
    if (markers.length > 0) return markers[0].position;
    return [CHENNAI_CENTER.latitude, CHENNAI_CENTER.longitude];
  }, [center, markers]);

  const points = useMemo(() => markers.map((entry) => entry.position), [markers]);

  function open(complaint) {
    if (onSelect) {
      onSelect(complaint);
      return;
    }
    const id = complaintId(complaint);
    if (id) navigate(`${detailBase}/${id}`);
  }

  return (
    <div className={cn('relative overflow-hidden rounded-2xl bg-stone-200 shadow-hair', className)}>
      <MapContainer
        center={resolvedCenter}
        zoom={zoom}
        scrollWheelZoom={interactive}
        dragging={interactive}
        doubleClickZoom={interactive}
        zoomControl={interactive}
        touchZoom={interactive}
        keyboard={interactive}
        preferCanvas
        className="h-full w-full"
        aria-label={ariaLabel}
      >
        <TileLayer url={TILE_URL} attribution={TILE_ATTRIBUTION} maxZoom={19} />
        <Recenter center={resolvedCenter} zoom={zoom} />
        <FitBounds points={points} enabled={fitToMarkers} />
        <KeepMeasured />

        {userPosition ? (
          <>
            <Marker
              position={[userPosition.latitude, userPosition.longitude]}
              icon={userLocationIcon()}
              interactive={false}
            />
            {radiusMeters ? (
              <Circle
                center={[userPosition.latitude, userPosition.longitude]}
                radius={radiusMeters}
                pathOptions={{
                  color: '#0B5C54',
                  weight: 1.4,
                  opacity: 0.45,
                  fillColor: '#0B5C54',
                  fillOpacity: 0.06,
                }}
              />
            ) : null}
          </>
        ) : null}

        {markers.map(({ complaint, position }) => {
          const id = complaintId(complaint);
          const status = statusOf(complaint);
          return (
            <Marker
              key={id || position.join(',')}
              position={position}
              icon={pinIcon({ color: statusHex(status), active: id === activeId })}
              zIndexOffset={id === activeId ? 800 : 0}
              keyboard
              alt={`${categoryLabel(categoryOf(complaint))} — ${status}`}
            >
              <Popup closeButton autoPan>
                <ComplaintPopup complaint={complaint} onOpen={() => open(complaint)} />
              </Popup>
            </Marker>
          );
        })}
      </MapContainer>

      {showLegend ? (
        <div className="pointer-events-none absolute bottom-2.5 left-2.5 z-[500] flex max-w-[calc(100%-1.25rem)] flex-wrap gap-x-3 gap-y-1 rounded-xl bg-paper/92 px-2.5 py-2 shadow-card backdrop-blur">
          {PUBLIC_STATUS_LIST.map((status) => (
            <span key={status} className="flex items-center gap-1.5 text-[0.66rem] font-semibold text-stone-600">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: STATUS_META[status].hex }}
              />
              {STATUS_META[status].label}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}
