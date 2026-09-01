import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';

import ComplaintCard from '../components/ComplaintCard';
import ComplaintMap from '../components/ComplaintMap';
import EmptyState from '../components/EmptyState';
import ErrorState from '../components/ErrorState';
import Icon from '../components/Icon';
import LoadingState from '../components/LoadingState';
import StatusBadge from '../components/StatusBadge';
import { myComplaints, nearby } from '../api/complaints';
import { useAuth } from '../contexts/AuthContext';
import { useSocket } from '../contexts/SocketContext';
import useGeolocation from '../hooks/useGeolocation';
import usePagination from '../hooks/usePagination';
import useRoom from '../hooks/useRoom';
import useSocketEvent from '../hooks/useSocketEvent';
import { LOCALITY_ROOM, SOCKET_EVENTS, STATUS } from '../utils/constants';
import { complaintId, patchById, statusOf } from '../utils/complaint';
import { formatRadius } from '../utils/format';

const NEARBY_RADIUS = 2000;
const NEARBY_LIMIT = 6;

function greeting() {
  const hour = new Date().getHours();
  if (hour < 5) return 'Still up';
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export default function Home() {
  const { user } = useAuth();
  const { isLive } = useSocket();
  const geo = useGeolocation({ immediate: true });
  const [freshIds, setFreshIds] = useState(() => new Set());

  const lat = geo.coords.latitude;
  const lng = geo.coords.longitude;

  /* ------------------------------------------------------- nearby activity */
  const fetchNearby = useCallback(
    ({ page, limit, signal }) =>
      nearby({ lat, lng, radius: NEARBY_RADIUS, page, limit }, { signal }),
    [lat, lng],
  );

  const near = usePagination(fetchNearby, {
    limit: NEARBY_LIMIT,
    deps: [lat.toFixed(4), lng.toFixed(4)],
  });

  /* ---------------------------------------------------------- your reports */
  const fetchMine = useCallback(
    ({ page, limit, signal }) => myComplaints({ page, limit }, { signal }),
    [],
  );

  const mine = usePagination(fetchMine, { limit: 3 });

  /* ------------------------------------------------------------------ live */
  useRoom(LOCALITY_ROOM);

  useSocketEvent(
    SOCKET_EVENTS.CREATED,
    (payload) => {
      const complaint = payload?.complaint || payload;
      const id = complaintId(complaint);
      if (!id) return;
      near.setItems((current) => {
        if (current.some((item) => complaintId(item) === id)) return current;
        return [complaint, ...current].slice(0, NEARBY_LIMIT + 4);
      });
      setFreshIds((current) => new Set(current).add(id));
    },
    true,
  );

  useSocketEvent(SOCKET_EVENTS.STATUS_CHANGED, (payload) => {
    if (!payload?.complaintId) return;
    const patch = { status: payload.newStatus, updatedAt: payload.at };
    near.setItems((current) => patchById(current, payload.complaintId, patch));
    mine.setItems((current) => patchById(current, payload.complaintId, patch));
  });

  useSocketEvent(SOCKET_EVENTS.SUPPORTED, (payload) => {
    if (!payload?.complaintId) return;
    const patch = { supportCount: payload.supportCount };
    near.setItems((current) => patchById(current, payload.complaintId, patch));
    mine.setItems((current) => patchById(current, payload.complaintId, patch));
  });

  // Let the "just now" highlight fade so the feed does not stay decorated.
  useEffect(() => {
    if (freshIds.size === 0) return undefined;
    const timer = setTimeout(() => setFreshIds(new Set()), 30000);
    return () => clearTimeout(timer);
  }, [freshIds]);

  const openMine = useMemo(
    () =>
      mine.items.filter(
        (item) => ![STATUS.RESOLVED, STATUS.CLOSED, STATUS.MERGED].includes(statusOf(item)),
      ).length,
    [mine.items],
  );

  const mapPoints = useMemo(() => near.items.slice(0, 12), [near.items]);

  return (
    <div className="mx-auto max-w-shell px-4 py-6 sm:px-6 sm:py-8">
      {/* ------------------------------------------------------------- hero */}
      <section className="relative overflow-hidden rounded-3xl bg-teal-700 px-5 py-7 shadow-lift sm:px-8 sm:py-9">
        <div className="kolam-dense pointer-events-none absolute inset-0 opacity-25" aria-hidden="true" />
        <div
          className="pointer-events-none absolute -right-20 -top-16 h-64 w-64 rounded-full bg-marigold-400/20 blur-3xl"
          aria-hidden="true"
        />

        <div className="relative max-w-2xl">
          <p className="eyebrow flex items-center gap-2 text-marigold-300">
            {isLive ? (
              <>
                <span className="relative flex h-2 w-2" aria-hidden="true">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-marigold-300 opacity-80" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-marigold-400" />
                </span>
                Live
              </>
            ) : (
              'CivicConnect AI'
            )}
          </p>

          <h1 className="mt-3 font-display text-display-md font-semibold leading-[1.05] tracking-tight text-white">
            {greeting()}
            {user?.name ? `, ${user.name.split(' ')[0]}` : ''}.
          </h1>
          <p className="mt-2.5 max-w-lg text-[0.95rem] leading-relaxed text-teal-100">
            Something broken on your street? Report it once and follow it all the way to fixed.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-2.5">
            <Link to="/report" className="btn btn-accent btn-lg">
              <Icon name="camera" size={18} />
              Report an issue
            </Link>
            <Link
              to="/nearby"
              className="btn btn-lg bg-white/10 text-white hover:bg-white/20"
            >
              <Icon name="map" size={17} />
              Explore the map
            </Link>
          </div>
        </div>
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_20.5rem]">
        {/* --------------------------------------------------- nearby feed */}
        <section aria-labelledby="cc-nearby-heading">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2
                id="cc-nearby-heading"
                className="font-display text-[1.3rem] font-semibold tracking-tight text-ink"
              >
                Happening around you
              </h2>
              <p className="mt-1 text-micro text-stone-500">
                Reports within {formatRadius(NEARBY_RADIUS)}
                {geo.isFallback ? ' of central Chennai' : ' of you'}
                {near.total > 0 ? ` · ${near.total} in total` : ''}
              </p>
            </div>
            <Link
              to="/nearby"
              className="btn btn-ghost btn-sm"
            >
              See all
              <Icon name="arrow-right" size={14} />
            </Link>
          </div>

          <div className="mt-4">
            {near.isInitialLoading ? (
              <LoadingState variant="cards" count={3} label="Loading nearby reports" />
            ) : near.error ? (
              <ErrorState
                title="Nearby reports did not load"
                error={near.error}
                onRetry={near.reload}
              />
            ) : near.items.length === 0 ? (
              <EmptyState
                icon="check-circle"
                title="Nothing reported around you"
                message="Either your neighbourhood is in good shape, or you are about to file the first report."
                action={
                  <Link to="/report" className="btn btn-primary">
                    <Icon name="plus" size={15} />
                    Report an issue
                  </Link>
                }
              />
            ) : (
              <div className="space-y-3">
                {near.items.slice(0, NEARBY_LIMIT).map((complaint) => (
                  <ComplaintCard
                    key={complaintId(complaint)}
                    complaint={complaint}
                    isNew={freshIds.has(complaintId(complaint))}
                    onSupportChange={(id, next) =>
                      near.setItems((current) =>
                        patchById(current, id, {
                          supportCount: next.supportCount,
                          hasUpvoted: next.hasUpvoted,
                        }),
                      )
                    }
                  />
                ))}
              </div>
            )}
          </div>
        </section>

        {/* -------------------------------------------------------- sidebar */}
        <aside className="space-y-4">
          {/* your reports */}
          <section className="card p-4" aria-labelledby="cc-mine-heading">
            <div className="flex items-center justify-between gap-3">
              <h2
                id="cc-mine-heading"
                className="font-display text-[1.05rem] font-semibold tracking-tight text-ink"
              >
                Your reports
              </h2>
              <Link to="/my-complaints" className="text-micro font-semibold text-teal-600 hover:underline">
                All {mine.total > 0 ? `(${mine.total})` : ''}
              </Link>
            </div>

            {mine.isInitialLoading ? (
              <LoadingState variant="text" count={3} className="mt-3" label="Loading your reports" />
            ) : mine.error ? (
              <ErrorState compact error={mine.error} onRetry={mine.reload} className="mt-3" />
            ) : mine.items.length === 0 ? (
              <p className="mt-3 text-[0.85rem] leading-relaxed text-stone-500">
                You have not filed anything yet. The first one takes about a minute.
              </p>
            ) : (
              <>
                {openMine > 0 ? (
                  <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-2.5 py-1 text-micro font-semibold text-teal-700">
                    <Icon name="clock" size={12} />
                    {openMine} still open
                  </p>
                ) : null}
                <ul className="mt-3 divide-y divide-stone-200">
                  {mine.items.map((complaint) => (
                    <li key={complaintId(complaint)}>
                      <Link
                        to={`/complaints/${complaintId(complaint)}`}
                        className="flex items-start gap-2.5 py-2.5 transition hover:opacity-80"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[0.86rem] font-semibold text-ink">
                            {complaint.title || 'Untitled report'}
                          </span>
                          <span className="mt-1 block">
                            <StatusBadge status={statusOf(complaint)} size="sm" />
                          </span>
                        </span>
                        <Icon
                          name="chevron-right"
                          size={15}
                          className="mt-1 shrink-0 text-stone-300"
                        />
                      </Link>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>

          {/* map preview */}
          <section className="card overflow-hidden" aria-labelledby="cc-map-heading">
            <div className="flex items-center justify-between gap-3 px-4 py-3">
              <h2
                id="cc-map-heading"
                className="font-display text-[1.05rem] font-semibold tracking-tight text-ink"
              >
                Your area
              </h2>
              <Link to="/nearby" className="text-micro font-semibold text-teal-600 hover:underline">
                Open map
              </Link>
            </div>
            {near.isInitialLoading ? (
              <LoadingState variant="map" className="h-56" label="Loading map" />
            ) : (
              <ComplaintMap
                complaints={mapPoints}
                center={{ latitude: lat, longitude: lng }}
                userPosition={geo.position}
                radiusMeters={NEARBY_RADIUS}
                zoom={14}
                interactive={false}
                showLegend
                className="h-56"
                ariaLabel="Map of reports near you"
              />
            )}
            <p className="px-4 py-3 text-micro leading-relaxed text-stone-500">
              {geo.isFallback
                ? 'Showing central Chennai — allow location access for your own street.'
                : 'Centred on your current location.'}
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
}
