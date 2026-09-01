import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';

import ComplaintCard from '../components/ComplaintCard';
import ComplaintMap from '../components/ComplaintMap';
import EmptyState from '../components/EmptyState';
import ErrorState from '../components/ErrorState';
import FilterPanel from '../components/FilterPanel';
import Icon from '../components/Icon';
import LoadingState from '../components/LoadingState';
import { nearby } from '../api/complaints';
import { useSocket } from '../contexts/SocketContext';
import useGeolocation from '../hooks/useGeolocation';
import usePagination from '../hooks/usePagination';
import useRoom from '../hooks/useRoom';
import useSocketEvent from '../hooks/useSocketEvent';
import { cn } from '../utils/cn';
import { complaintId, latLngOf, patchById, severityOf, statusOf } from '../utils/complaint';
import { LOCALITY_ROOM, SOCKET_EVENTS } from '../utils/constants';
import { categoryLabel, formatRadius, pluralize } from '../utils/format';

const PAGE_LIMIT = 12;
const DEFAULT_FILTERS = { radius: 2000 };

/** Metres between two { lat, lng } points — decides if a live report is in view. */
function metresBetween(a, b) {
  if (!a || !b) return Number.POSITIVE_INFINITY;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

export default function Nearby() {
  const { isLive } = useSocket();
  const geo = useGeolocation({ immediate: true });
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [view, setView] = useState('list');
  const [activeId, setActiveId] = useState(null);
  const [freshIds, setFreshIds] = useState(() => new Set());

  const lat = geo.coords.latitude;
  const lng = geo.coords.longitude;
  const radius = Number(filters.radius) || 2000;

  /* ---------------------------------------------------------------- fetching */
  const fetchPage = useCallback(
    ({ page, limit, signal }) =>
      nearby(
        {
          lat,
          lng,
          radius,
          category: filters.category,
          status: filters.status,
          severity: filters.severity,
          days: filters.days,
          page,
          limit,
        },
        { signal },
      ),
    [lat, lng, radius, filters.category, filters.status, filters.severity, filters.days],
  );

  const feed = usePagination(fetchPage, {
    limit: PAGE_LIMIT,
    deps: [
      lat.toFixed(4),
      lng.toFixed(4),
      radius,
      filters.category || '',
      filters.status || '',
      filters.severity || '',
      filters.days || '',
    ],
  });

  /* -------------------------------------------------------------------- live */
  useRoom(LOCALITY_ROOM);

  const matchesFilters = useCallback(
    (complaint) => {
      if (filters.category && complaint.category !== filters.category) return false;
      if (filters.status && statusOf(complaint) !== filters.status) return false;
      if (filters.severity && severityOf(complaint) !== filters.severity) return false;
      const point = latLngOf(complaint);
      if (point && metresBetween({ lat, lng }, point) > radius) return false;
      return true;
    },
    [filters.category, filters.status, filters.severity, lat, lng, radius],
  );

  useSocketEvent(SOCKET_EVENTS.CREATED, (payload) => {
    const complaint = payload?.complaint || payload;
    const id = complaintId(complaint);
    if (!id || !matchesFilters(complaint)) return;
    feed.setItems((current) => {
      if (current.some((item) => complaintId(item) === id)) return current;
      return [complaint, ...current];
    });
    setFreshIds((current) => new Set(current).add(id));
  });

  useSocketEvent(SOCKET_EVENTS.STATUS_CHANGED, (payload) => {
    if (!payload?.complaintId) return;
    feed.setItems((current) =>
      patchById(current, payload.complaintId, {
        status: payload.newStatus,
        updatedAt: payload.at,
      }),
    );
  });

  useSocketEvent(SOCKET_EVENTS.SUPPORTED, (payload) => {
    if (!payload?.complaintId) return;
    feed.setItems((current) =>
      patchById(current, payload.complaintId, { supportCount: payload.supportCount }),
    );
  });

  // The "just now" ring is a nudge, not a permanent label.
  useEffect(() => {
    if (freshIds.size === 0) return undefined;
    const timer = setTimeout(() => setFreshIds(new Set()), 30000);
    return () => clearTimeout(timer);
  }, [freshIds]);

  /* ------------------------------------------------------------------ derived */
  const activeComplaint = useMemo(
    () => feed.items.find((item) => complaintId(item) === activeId) || null,
    [feed.items, activeId],
  );

  const activeFilterLabels = useMemo(() => {
    const labels = [];
    if (filters.category) labels.push(categoryLabel(filters.category));
    if (filters.status) labels.push(filters.status);
    if (filters.severity) labels.push(filters.severity);
    if (filters.days) labels.push(`last ${filters.days} days`);
    return labels;
  }, [filters]);

  function patchSupport(id, next) {
    feed.setItems((current) =>
      patchById(current, id, {
        supportCount: next.supportCount,
        hasUpvoted: next.hasUpvoted,
      }),
    );
  }

  return (
    <div className="mx-auto max-w-shell px-4 py-6 sm:px-6 sm:py-8">
      {/* ----------------------------------------------------------- heading */}
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow flex items-center gap-2">
            {isLive ? (
              <>
                <span className="relative flex h-2 w-2" aria-hidden="true">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-teal-400 opacity-70" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-teal-500" />
                </span>
                Live feed
              </>
            ) : (
              'Community feed'
            )}
          </p>
          <h1 className="mt-2 font-display text-display-sm font-semibold tracking-tight text-ink">
            Nearby issues
          </h1>
          <p className="mt-1.5 text-micro text-stone-500">
            Within {formatRadius(radius)}
            {geo.isFallback ? ' of central Chennai' : ' of you'}
            {feed.total > 0 ? ` · ${pluralize(feed.total, 'report')}` : ''}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={geo.locate}
            className="btn btn-outline btn-sm"
            disabled={geo.isLocating}
          >
            <Icon
              name={geo.isLocating ? 'spinner' : 'crosshair'}
              size={14}
              className={geo.isLocating ? 'animate-spin' : undefined}
            />
            {geo.isLocating ? 'Locating' : 'Use my location'}
          </button>

          <div
            className="inline-flex rounded-full border border-stone-200 bg-paper p-0.5 shadow-hair"
            role="group"
            aria-label="Choose how to browse reports"
          >
            {[
              { key: 'list', label: 'List', icon: 'list' },
              { key: 'map', label: 'Map', icon: 'map' },
            ].map((option) => (
              <button
                key={option.key}
                type="button"
                onClick={() => setView(option.key)}
                aria-pressed={view === option.key}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-micro font-semibold transition',
                  view === option.key
                    ? 'bg-teal-500 text-white shadow-hair'
                    : 'text-stone-500 hover:text-ink',
                )}
              >
                <Icon name={option.icon} size={14} />
                {option.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      {geo.error && geo.isFallback ? (
        <p className="mt-4 flex items-start gap-2 rounded-2xl bg-marigold-50 px-3.5 py-2.5 text-micro leading-relaxed text-marigold-800">
          <Icon name="info" size={14} className="mt-0.5 shrink-0" />
          Location is switched off, so this list is centred on central Chennai. Allow location
          access for reports on your own street.
        </p>
      ) : null}

      {/* ----------------------------------------------------------- filters */}
      <FilterPanel
        value={filters}
        onChange={(next) => {
          setFilters(next);
          setActiveId(null);
        }}
        fields={['category', 'status', 'severity', 'days', 'radius']}
        className="mt-5"
      />

      {activeFilterLabels.length > 0 ? (
        <p className="mt-2.5 text-micro text-stone-500">
          Filtered by {activeFilterLabels.join(' · ')}
        </p>
      ) : null}

      {/* -------------------------------------------------------------- body */}
      <div className="mt-5">
        {feed.isInitialLoading ? (
          view === 'map' ? (
            <LoadingState variant="map" className="h-[26rem]" label="Loading map" />
          ) : (
            <LoadingState variant="cards" count={4} label="Loading nearby reports" />
          )
        ) : feed.error ? (
          <ErrorState
            title="Nearby reports did not load"
            error={feed.error}
            onRetry={feed.reload}
          />
        ) : feed.items.length === 0 ? (
          <EmptyState
            icon="search"
            title="No reports match this view"
            message={
              activeFilterLabels.length > 0
                ? 'Try widening the radius or clearing a filter.'
                : 'Nothing has been reported in this area yet. You could be the first.'
            }
            action={
              activeFilterLabels.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setFilters(DEFAULT_FILTERS)}
                  className="btn btn-outline"
                >
                  <Icon name="refresh" size={15} />
                  Reset filters
                </button>
              ) : (
                <Link to="/report" className="btn btn-primary">
                  <Icon name="plus" size={15} />
                  Report an issue
                </Link>
              )
            }
          />
        ) : view === 'map' ? (
          /* --------------------------------------------------------- map view */
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_21rem]">
            <ComplaintMap
              complaints={feed.items}
              center={{ latitude: lat, longitude: lng }}
              userPosition={geo.position}
              radiusMeters={radius}
              activeId={activeId}
              onSelect={(complaint) => setActiveId(complaintId(complaint))}
              fitToMarkers
              showLegend
              className="h-[24rem] rounded-3xl sm:h-[32rem]"
              ariaLabel="Map of nearby reports"
            />

            <aside aria-live="polite">
              {activeComplaint ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="eyebrow">Selected report</p>
                    <button
                      type="button"
                      onClick={() => setActiveId(null)}
                      className="rounded-full p-1.5 text-stone-400 transition hover:bg-stone-100 hover:text-ink"
                      aria-label="Clear selection"
                    >
                      <Icon name="x" size={14} />
                    </button>
                  </div>
                  <ComplaintCard
                    complaint={activeComplaint}
                    onSupportChange={patchSupport}
                  />
                </div>
              ) : (
                <EmptyState
                  compact
                  icon="map-pin"
                  title="Pick a pin"
                  message="Tap any marker to see the report behind it."
                />
              )}
            </aside>
          </div>
        ) : (
          /* -------------------------------------------------------- list view */
          <>
            <div className="space-y-3">
              {feed.items.map((complaint) => (
                <ComplaintCard
                  key={complaintId(complaint)}
                  complaint={complaint}
                  isNew={freshIds.has(complaintId(complaint))}
                  onSupportChange={patchSupport}
                />
              ))}
            </div>

            {feed.hasMore ? (
              <div className="mt-5 flex justify-center">
                <button
                  type="button"
                  onClick={feed.loadMore}
                  className="btn btn-outline"
                  disabled={feed.loadingMore}
                >
                  <Icon
                    name={feed.loadingMore ? 'spinner' : 'chevron-down'}
                    size={15}
                    className={feed.loadingMore ? 'animate-spin' : undefined}
                  />
                  {feed.loadingMore ? 'Loading' : 'Load more reports'}
                </button>
              </div>
            ) : (
              <p className="mt-5 text-center text-micro text-stone-400">
                That is everything within {formatRadius(radius)}.
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}
