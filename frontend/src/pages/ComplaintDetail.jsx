import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';

import CategoryIcon from '../components/CategoryIcon';
import CommentSection from '../components/CommentSection';
import ComplaintMap from '../components/ComplaintMap';
import ComplaintTimeline from '../components/ComplaintTimeline';
import ErrorState from '../components/ErrorState';
import Icon from '../components/Icon';
import LoadingState from '../components/LoadingState';
import SeverityBadge from '../components/SeverityBadge';
import StatusBadge from '../components/StatusBadge';
import UpvoteButton from '../components/UpvoteButton';
import { getComplaint } from '../api/complaints';
import { useAuth } from '../contexts/AuthContext';
import useRoom from '../hooks/useRoom';
import useSocketEvent from '../hooks/useSocketEvent';
import { cn } from '../utils/cn';
import {
  addressOf,
  classificationOf,
  commentCountOf,
  complaintId,
  distanceOf,
  entityId,
  imageUrlOf,
  isOwnedBy,
  latLngOf,
  reporterOf,
  resolutionImagesOf,
  routingOf,
  severityOf,
  statusOf,
  summaryOf,
  supportCountOf,
  transcriptOf,
} from '../utils/complaint';
import { ROOMS, SOCKET_EVENTS, STATUS, STATUS_META } from '../utils/constants';
import {
  categoryLabel,
  dateTime,
  departmentLabel,
  formatCoord,
  formatDistance,
  mediaUrl,
  relativeTime,
  scorePercent,
  statusBlurb,
  subcategoryLabel,
  titleFromEnum,
} from '../utils/format';

export default function ComplaintDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const commentAnchor = useRef(null);

  const [complaint, setComplaint] = useState(null);
  const [statusHistory, setStatusHistory] = useState([]);
  const [hasUpvoted, setHasUpvoted] = useState(false);
  const [commentCount, setCommentCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const wantsComment =
    searchParams.get('focusComment') === '1' || searchParams.get('comment') === '1';

  /* ---------------------------------------------------------------- fetching */
  const load = useCallback(
    async (signal) => {
      setLoading(true);
      setError(null);
      try {
        const data = await getComplaint(id, { signal });
        if (signal?.aborted) return;
        setComplaint(data?.complaint || null);
        setStatusHistory(Array.isArray(data?.statusHistory) ? data.statusHistory : []);
        setHasUpvoted(Boolean(data?.hasUpvoted));
        setCommentCount(Number(data?.commentCount ?? 0));
      } catch (caught) {
        if (caught?.code === 'CANCELLED' || signal?.aborted) return;
        setError(caught);
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [id],
  );

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  /* -------------------------------------------------------------------- live */
  useRoom(ROOMS.complaint(id), Boolean(id));

  useSocketEvent(SOCKET_EVENTS.STATUS_CHANGED, (payload) => {
    if (String(payload?.complaintId ?? '') !== String(id)) return;
    // The timeline appends the rail entry itself; here we only move the header.
    setComplaint((current) =>
      current ? { ...current, status: payload.newStatus, updatedAt: payload.at } : current,
    );
  });

  useSocketEvent(SOCKET_EVENTS.SUPPORTED, (payload) => {
    if (String(payload?.complaintId ?? '') !== String(id)) return;
    setComplaint((current) =>
      current ? { ...current, supportCount: payload.supportCount } : current,
    );
  });

  useSocketEvent(SOCKET_EVENTS.COMMENT_NEW, (payload) => {
    if (String(payload?.complaintId ?? '') !== String(id)) return;
    setCommentCount((current) => current + 1);
  });

  /* --------------------------------------------- deep link into the comments */
  useEffect(() => {
    if (!wantsComment || loading || !complaint) return;
    const node = commentAnchor.current;
    if (!node) return;
    node.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [wantsComment, loading, complaint]);

  /* ----------------------------------------------------------------- derived */
  const point = useMemo(() => (complaint ? latLngOf(complaint) : null), [complaint]);
  const classification = useMemo(
    () => (complaint ? classificationOf(complaint) : null),
    [complaint],
  );
  const routing = useMemo(() => (complaint ? routingOf(complaint) : null), [complaint]);
  const resolutionImages = useMemo(
    () => (complaint ? resolutionImagesOf(complaint) : []),
    [complaint],
  );

  const duplicates = useMemo(
    () => (Array.isArray(complaint?.duplicates) ? complaint.duplicates : []),
    [complaint],
  );
  const duplicateOfId = complaint?.duplicateOf ? entityId(complaint.duplicateOf) : '';

  if (loading) {
    return (
      <div className="mx-auto max-w-shell px-4 py-6 sm:px-6 sm:py-8">
        <LoadingState variant="text" count={2} label="Loading report" />
        <LoadingState variant="cards" count={2} className="mt-6" />
      </div>
    );
  }

  if (error || !complaint) {
    return (
      <div className="mx-auto max-w-shell px-4 py-6 sm:px-6 sm:py-8">
        <ErrorState
          title="This report did not load"
          error={error}
          onRetry={() => load()}
        />
        <div className="mt-4">
          <Link to="/nearby" className="btn btn-ghost btn-sm">
            <Icon name="arrow-left" size={14} />
            Back to nearby reports
          </Link>
        </div>
      </div>
    );
  }

  const status = statusOf(complaint);
  const meta = STATUS_META[status] || STATUS_META.SUBMITTED;
  const address = addressOf(complaint);
  const distance = distanceOf(complaint);
  const image = mediaUrl(imageUrlOf(complaint));
  const transcript = transcriptOf(complaint);
  const summary = summaryOf(complaint);
  const reporter = reporterOf(complaint);
  const isMine = isOwnedBy(complaint, user);
  const canComment = ![STATUS.MERGED, STATUS.FAILED].includes(status);

  return (
    <div className="mx-auto max-w-shell px-4 py-6 sm:px-6 sm:py-8">
      <Link to="/nearby" className="btn btn-ghost btn-sm -ml-2">
        <Icon name="arrow-left" size={14} />
        Back
      </Link>

      {/* ------------------------------------------------------------- header */}
      <header className="mt-3">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={status} size="md" />
          <SeverityBadge severity={severityOf(complaint)} />
          <span className="inline-flex items-center gap-1.5 rounded-full bg-stone-100 px-2.5 py-1 text-micro font-semibold text-stone-600">
            <CategoryIcon category={complaint.category} size="sm" />
            {categoryLabel(complaint.category)}
          </span>
          {isMine ? (
            <span className="rounded-full bg-teal-50 px-2.5 py-1 text-micro font-semibold text-teal-700">
              Your report
            </span>
          ) : null}
        </div>

        <h1 className="mt-3 font-display text-display-sm font-semibold leading-tight tracking-tight text-ink">
          {complaint.title || categoryLabel(complaint.category)}
        </h1>

        <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-micro text-stone-500">
          <span className="inline-flex items-center gap-1.5">
            <Icon name="clock" size={13} />
            Reported {relativeTime(complaint.createdAt)}
          </span>
          {address ? (
            <span className="inline-flex items-center gap-1.5">
              <Icon name="map-pin" size={13} />
              {address}
            </span>
          ) : null}
          {distance !== null ? (
            <span className="inline-flex items-center gap-1.5">
              <Icon name="crosshair" size={13} />
              {formatDistance(distance)} away
            </span>
          ) : null}
          <span className="data text-stone-400">#{complaintId(complaint).slice(-6)}</span>
        </p>

        <p
          className="mt-3 rounded-2xl px-3.5 py-2.5 text-[0.85rem] leading-relaxed"
          style={{ backgroundColor: `${meta.hex}14`, color: meta.hex }}
        >
          {statusBlurb(status)}
        </p>
      </header>

      <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1fr)_20.5rem]">
        {/* ------------------------------------------------------------ main */}
        <div className="space-y-5">
          {/* description + media */}
          <section className="card overflow-hidden" aria-labelledby="cc-report-body">
            {image ? (
              <img
                src={image}
                alt={`Photo submitted with the report: ${complaint.title || 'civic issue'}`}
                className="h-56 w-full object-cover sm:h-72"
                loading="lazy"
              />
            ) : null}

            <div className="px-4 py-4 sm:px-5 sm:py-5">
              <h2
                id="cc-report-body"
                className="font-display text-lg font-semibold tracking-tight text-ink"
              >
                What was reported
              </h2>
              <p className="mt-2 whitespace-pre-line text-[0.92rem] leading-relaxed text-stone-700">
                {complaint.description || 'No description was provided.'}
              </p>

              {transcript ? (
                <div className="mt-4 rounded-2xl bg-stone-50 px-3.5 py-3">
                  <p className="eyebrow flex items-center gap-1.5">
                    <Icon name="mic" size={12} />
                    Voice note transcript
                  </p>
                  <p className="mt-1.5 text-[0.85rem] italic leading-relaxed text-stone-600">
                    “{transcript}”
                  </p>
                </div>
              ) : null}
            </div>
          </section>

          {/* location */}
          {point ? (
            <section className="card overflow-hidden" aria-labelledby="cc-where">
              <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5">
                <h2
                  id="cc-where"
                  className="font-display text-lg font-semibold tracking-tight text-ink"
                >
                  Where it is
                </h2>
                <span className="data text-micro text-stone-400">
                  {formatCoord(point.lat)}, {formatCoord(point.lng)}
                </span>
              </div>
              <ComplaintMap
                complaints={[complaint]}
                center={{ latitude: point.lat, longitude: point.lng }}
                zoom={16}
                activeId={complaintId(complaint)}
                interactive
                className="h-60 sm:h-72"
                ariaLabel="Map showing where this issue was reported"
              />
            </section>
          ) : null}

          {/* AI read */}
          {classification ? (
            <section className="card px-4 py-4 sm:px-5 sm:py-5" aria-labelledby="cc-ai">
              <div className="flex items-center justify-between gap-3">
                <h2
                  id="cc-ai"
                  className="flex items-center gap-2 font-display text-lg font-semibold tracking-tight text-ink"
                >
                  <Icon name="sparkles" size={17} className="text-marigold-500" />
                  How the AI read it
                </h2>
                {classification.confidence !== null ? (
                  <span className="data text-micro text-stone-500">
                    {scorePercent(classification.confidence)} confident
                  </span>
                ) : null}
              </div>

              {summary ? (
                <p className="mt-2.5 text-[0.9rem] leading-relaxed text-stone-700">{summary}</p>
              ) : null}

              <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Fact label="Category" value={categoryLabel(classification.category)} />
                <Fact
                  label="Sub-type"
                  value={
                    classification.subcategory
                      ? subcategoryLabel(classification.subcategory)
                      : '—'
                  }
                />
                <Fact label="Severity" value={titleFromEnum(classification.severity)} />
                <Fact
                  label="Urgency"
                  value={classification.urgency ? titleFromEnum(classification.urgency) : '—'}
                />
              </dl>

              {classification.labels.length > 0 ? (
                <div className="mt-3.5 flex flex-wrap gap-1.5">
                  {classification.labels.map((label) => (
                    <span
                      key={label}
                      className="rounded-full bg-stone-100 px-2 py-0.5 text-micro text-stone-600"
                    >
                      {label}
                    </span>
                  ))}
                </div>
              ) : null}

              {classification.model ? (
                <p className="mt-3 text-micro text-stone-400">
                  Classified by <span className="data">{classification.model}</span>
                </p>
              ) : null}
            </section>
          ) : null}

          {/* routing */}
          {routing && (routing.department || routing.reason) ? (
            <section className="card px-4 py-4 sm:px-5 sm:py-5" aria-labelledby="cc-routing">
              <h2
                id="cc-routing"
                className="flex items-center gap-2 font-display text-lg font-semibold tracking-tight text-ink"
              >
                <Icon name="route" size={17} className="text-teal-500" />
                Where it was sent
              </h2>

              <p className="mt-2.5 flex items-center gap-2 text-[0.95rem] font-semibold text-ink">
                <Icon name="building" size={16} className="text-stone-400" />
                {routing.department ? departmentLabel(routing.department) : 'Awaiting assignment'}
              </p>

              {routing.reason ? (
                <p className="mt-2 text-[0.88rem] leading-relaxed text-stone-600">
                  {routing.reason}
                </p>
              ) : null}

              <div className="mt-3 flex flex-wrap items-center gap-2">
                {routing.confidence !== null ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-2.5 py-1 text-micro font-semibold text-teal-700">
                    <Icon name="target" size={12} />
                    {scorePercent(routing.confidence)} routing confidence
                  </span>
                ) : null}
                {routing.rule ? (
                  <span className="rounded-full bg-stone-100 px-2.5 py-1 text-micro text-stone-600">
                    Matched by <span className="data">{routing.rule}</span>
                  </span>
                ) : null}
              </div>
            </section>
          ) : null}

          {/* duplicates */}
          {duplicateOfId || duplicates.length > 0 ? (
            <section
              className="card border-marigold-200 bg-marigold-50/40 px-4 py-4 sm:px-5 sm:py-5"
              aria-labelledby="cc-dupes"
            >
              <h2
                id="cc-dupes"
                className="flex items-center gap-2 font-display text-lg font-semibold tracking-tight text-ink"
              >
                <Icon name="copy" size={17} className="text-marigold-600" />
                {duplicateOfId ? 'Merged into another report' : 'Reports merged into this one'}
              </h2>

              {duplicateOfId ? (
                <>
                  <p className="mt-2 text-[0.88rem] leading-relaxed text-stone-600">
                    The pipeline matched this to an earlier report of the same issue, so the
                    conversation and the fix live over there.
                  </p>
                  <Link
                    to={`/complaints/${duplicateOfId}`}
                    className="btn btn-outline btn-sm mt-3"
                  >
                    <Icon name="arrow-right" size={14} />
                    Open the original report
                  </Link>
                </>
              ) : (
                <>
                  <p className="mt-2 text-[0.88rem] leading-relaxed text-stone-600">
                    {duplicates.length === 1
                      ? 'One other resident reported the same issue.'
                      : `${duplicates.length} other residents reported the same issue.`}{' '}
                    Their reports were folded in here.
                  </p>
                  <ul className="mt-3 divide-y divide-marigold-200/70">
                    {duplicates.map((duplicate) => {
                      const dupeId = entityId(duplicate);
                      return (
                        <li key={dupeId || duplicate?.title} className="py-2.5">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <p className="truncate text-[0.86rem] font-semibold text-ink">
                                {duplicate?.title || 'Duplicate report'}
                              </p>
                              <p className="mt-0.5 text-micro text-stone-500">
                                {duplicate?.createdAt ? relativeTime(duplicate.createdAt) : ''}
                                {Number.isFinite(Number(duplicate?.finalScore))
                                  ? ` · ${scorePercent(duplicate.finalScore)} match`
                                  : ''}
                              </p>
                            </div>
                            {duplicate?.band ? (
                              <span className="shrink-0 rounded-full bg-marigold-100 px-2 py-0.5 text-micro font-semibold text-marigold-800">
                                {titleFromEnum(duplicate.band)}
                              </span>
                            ) : null}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </>
              )}
            </section>
          ) : null}

          {/* resolution proof */}
          {resolutionImages.length > 0 ? (
            <section className="card px-4 py-4 sm:px-5 sm:py-5" aria-labelledby="cc-proof">
              <h2
                id="cc-proof"
                className="flex items-center gap-2 font-display text-lg font-semibold tracking-tight text-ink"
              >
                <Icon name="camera" size={17} className="text-status-resolved" />
                Photos from the field
              </h2>
              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                {resolutionImages.map((url) => (
                  <img
                    key={url}
                    src={mediaUrl(url)}
                    alt="Photo attached by the department while working on this report"
                    className="h-28 w-full rounded-xl object-cover"
                    loading="lazy"
                  />
                ))}
              </div>
            </section>
          ) : null}

          {/* timeline */}
          <ComplaintTimeline
            complaintId={complaintId(complaint)}
            history={statusHistory}
            createdAt={complaint.createdAt}
          />

          {/* comments */}
          <div ref={commentAnchor} className="scroll-mt-24">
            <CommentSection
              complaintId={complaintId(complaint)}
              autoFocus={wantsComment}
              canComment={canComment}
              onCountChange={setCommentCount}
            />
          </div>
        </div>

        {/* ---------------------------------------------------------- sidebar */}
        <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
          <section className="card px-4 py-4" aria-labelledby="cc-support">
            <h2 id="cc-support" className="font-display text-base font-semibold tracking-tight text-ink">
              Community support
            </h2>
            <p className="mt-1 text-micro leading-relaxed text-stone-500">
              Reports with more support get prioritised by the department.
            </p>
            <div className="mt-3.5">
              <UpvoteButton
                complaintId={complaintId(complaint)}
                count={supportCountOf(complaint)}
                hasUpvoted={hasUpvoted}
                size="lg"
                disabled={isMine}
                onChange={(next) => {
                  setHasUpvoted(next.hasUpvoted);
                  setComplaint((current) =>
                    current ? { ...current, supportCount: next.supportCount } : current,
                  );
                }}
              />
            </div>
            {isMine ? (
              <p className="mt-2 text-micro text-stone-400">You cannot support your own report.</p>
            ) : null}
          </section>

          <section className="card px-4 py-4" aria-labelledby="cc-facts">
            <h2 id="cc-facts" className="font-display text-base font-semibold tracking-tight text-ink">
              Report details
            </h2>
            <dl className="mt-3 space-y-3">
              <Row label="Filed" value={dateTime(complaint.createdAt)} />
              {complaint.updatedAt ? (
                <Row label="Last update" value={relativeTime(complaint.updatedAt)} />
              ) : null}
              <Row
                label="Department"
                value={
                  routing?.department ? departmentLabel(routing.department) : 'Not assigned yet'
                }
              />
              <Row label="Reported by" value={isMine ? 'You' : reporter?.name || 'A resident'} />
              <Row label="Comments" value={String(commentCount || commentCountOf(complaint))} />
            </dl>
          </section>

          <section className="card-hair px-4 py-3.5">
            <p className="text-micro leading-relaxed text-stone-500">
              Seeing the same problem somewhere else? File it separately so the department can
              track each location.
            </p>
            <Link to="/report" className="btn btn-outline btn-sm mt-3 w-full">
              <Icon name="plus" size={14} />
              Report another issue
            </Link>
          </section>
        </aside>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ bits */

function Fact({ label, value }) {
  return (
    <div>
      <dt className="text-[0.66rem] font-semibold uppercase tracking-wide text-stone-400">
        {label}
      </dt>
      <dd className="mt-0.5 text-[0.88rem] font-semibold text-ink">{value}</dd>
    </div>
  );
}

function Row({ label, value, className = '' }) {
  return (
    <div className={cn('flex items-start justify-between gap-3', className)}>
      <dt className="text-micro text-stone-500">{label}</dt>
      <dd className="max-w-[60%] text-right text-micro font-semibold text-ink">{value}</dd>
    </div>
  );
}
