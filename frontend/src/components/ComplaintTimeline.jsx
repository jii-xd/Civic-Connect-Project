import { useEffect, useMemo, useState } from 'react';

import Icon from './Icon';
import { cn } from '../utils/cn';
import { SOCKET_EVENTS, STATUS_META } from '../utils/constants';
import useSocketEvent from '../hooks/useSocketEvent';
import { dateTime, mediaUrl, relativeTime, roleLabel, statusLabel } from '../utils/format';

/** Icon for each lifecycle state, so the rail reads without colour alone. */
const STATUS_ICON = {
  PROCESSING: 'sparkles',
  SUBMITTED: 'flag',
  ACKNOWLEDGED: 'eye',
  IN_PROGRESS: 'wrench',
  RESOLVED: 'check',
  CLOSED: 'archive',
  MERGED: 'copy',
  FAILED: 'alert-triangle',
};

function entryKey(entry, index) {
  return String(entry?.id ?? entry?._id ?? `${entry?.status}-${entry?.at ?? index}`);
}

function normalise(raw) {
  if (!raw) return null;
  const status = raw.status || raw.toStatus || raw.to || raw.newStatus;
  if (!status) return null;
  return {
    id: raw.id ?? raw._id ?? null,
    status,
    from: raw.fromStatus || raw.from || raw.previousStatus || raw.oldStatus || null,
    remark: raw.remark || raw.note || raw.comment || '',
    at: raw.at || raw.createdAt || raw.changedAt || raw.updatedAt || null,
    actor: raw.changedBy || raw.by || raw.officer || raw.user || null,
    images: [
      ...(Array.isArray(raw.images) ? raw.images : []),
      ...(raw.imageUrl ? [raw.imageUrl] : []),
      ...(raw.image ? [raw.image] : []),
      ...(Array.isArray(raw.resolutionImages) ? raw.resolutionImages : []),
    ].filter(Boolean),
  };
}

function actorLine(actor) {
  if (!actor) return '';
  const name = actor.name || actor.fullName || '';
  const role = actor.role ? roleLabel(actor.role) : '';
  if (name && role) return `${name} · ${role}`;
  return name || role;
}

/**
 * Status history for one report, oldest at the top. A `complaint:statusChanged`
 * event on the complaint room appends to the rail live, so a citizen watching the
 * page sees an officer's action the moment it happens.
 *
 * @param {object} props
 * @param {string} props.complaintId
 * @param {Array}  props.history     entries from the API
 * @param {string} [props.createdAt] used for the "Reported" root node
 * @param {(status:string, payload:object)=>void} [props.onStatusChange]
 */
export default function ComplaintTimeline({
  complaintId,
  history = [],
  createdAt,
  onStatusChange,
  className = '',
}) {
  const [live, setLive] = useState([]);

  // A fresh report clears anything we appended for the previous one.
  useEffect(() => {
    setLive([]);
  }, [complaintId]);

  useSocketEvent(
    SOCKET_EVENTS.STATUS_CHANGED,
    (payload) => {
      const forThis = String(payload?.complaintId ?? payload?.id ?? '');
      if (forThis !== String(complaintId)) return;
      const entry = normalise(payload);
      if (!entry) return;
      setLive((current) => [...current, { ...entry, isLive: true }]);
      onStatusChange?.(entry.status, payload);
    },
    Boolean(complaintId),
  );

  const entries = useMemo(() => {
    const base = (Array.isArray(history) ? history : []).map(normalise).filter(Boolean);
    const merged = [...base];

    for (const entry of live) {
      // The API list may already contain an event we also received live.
      const duplicate = merged.some(
        (existing) =>
          existing.status === entry.status &&
          (existing.id ? existing.id === entry.id : existing.at === entry.at),
      );
      if (!duplicate) merged.push(entry);
    }

    return merged.sort((a, b) => {
      const left = a.at ? new Date(a.at).getTime() : 0;
      const right = b.at ? new Date(b.at).getTime() : 0;
      return left - right;
    });
  }, [history, live]);

  const nodes = [
    {
      id: 'reported',
      status: 'SUBMITTED',
      label: 'Reported',
      at: createdAt || entries[0]?.at || null,
      remark: 'Filed by a resident and routed by the AI pipeline.',
      root: true,
      images: [],
    },
    ...entries.filter((entry) => !(entry.status === 'SUBMITTED' && entries.indexOf(entry) === 0)),
  ];

  return (
    <section className={cn('card px-4 py-4 sm:px-5 sm:py-5', className)} aria-labelledby="cc-timeline">
      <h2
        id="cc-timeline"
        className="mb-4 flex items-center gap-2 font-display text-lg font-semibold tracking-tight text-ink"
      >
        <Icon name="clock" size={17} className="text-teal-500" />
        Progress
      </h2>

      <ol className="relative">
        {nodes.map((node, index) => {
          const meta = STATUS_META[node.status] || STATUS_META.SUBMITTED;
          const isLast = index === nodes.length - 1;
          const actor = actorLine(node.actor);

          return (
            <li
              key={node.root ? 'reported' : entryKey(node, index)}
              className={cn('relative flex gap-3.5 pb-5 last:pb-0', node.isLive && 'animate-slide-up')}
            >
              {/* rail */}
              {!isLast ? (
                <span
                  className="absolute left-[13px] top-8 bottom-0 w-px bg-stone-200"
                  aria-hidden="true"
                />
              ) : null}

              <span
                className={cn(
                  'relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-white shadow-hair',
                  meta.dot,
                )}
                aria-hidden="true"
              >
                <Icon name={STATUS_ICON[node.status] || 'flag'} size={14} strokeWidth={2} />
              </span>

              <div className="min-w-0 flex-1 pt-0.5">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <h3 className="text-[0.9rem] font-semibold text-ink">
                    {node.label || statusLabel(node.status)}
                  </h3>
                  {node.at ? (
                    <time
                      className="data text-stone-400"
                      dateTime={node.at}
                      title={dateTime(node.at)}
                    >
                      {relativeTime(node.at)}
                    </time>
                  ) : null}
                  {node.isLive ? (
                    <span className="rounded-full bg-marigold-100 px-1.5 py-0.5 text-[0.62rem] font-bold uppercase tracking-wider text-marigold-600">
                      New
                    </span>
                  ) : null}
                </div>

                {actor ? <p className="mt-0.5 text-micro text-stone-500">{actor}</p> : null}

                {node.remark ? (
                  <p className="mt-1.5 whitespace-pre-wrap text-[0.85rem] leading-relaxed text-stone-600">
                    {node.remark}
                  </p>
                ) : null}

                {node.images?.length ? (
                  <ul className="mt-2.5 flex flex-wrap gap-2">
                    {node.images.map((image, imageIndex) => (
                      <li key={`${image}-${imageIndex}`}>
                        <a
                          href={mediaUrl(image)}
                          target="_blank"
                          rel="noreferrer"
                          className="block overflow-hidden rounded-xl shadow-hair transition hover:shadow-lift"
                        >
                          <img
                            src={mediaUrl(image)}
                            alt={`Work photo from the ${statusLabel(node.status).toLowerCase()} update`}
                            loading="lazy"
                            className="h-20 w-28 object-cover"
                          />
                        </a>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
