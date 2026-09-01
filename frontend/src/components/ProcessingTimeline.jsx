import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';

import DuplicateResultCard from './DuplicateResultCard';
import Icon from './Icon';
import { getProcessingStatus } from '../api/complaints';
import { useSocket } from '../contexts/SocketContext';
import useRoom from '../hooks/useRoom';
import useSocketEvent from '../hooks/useSocketEvent';
import { cn } from '../utils/cn';
import { departmentOf } from '../utils/complaint';
import {
  PIPELINE_STAGES,
  PIPELINE_STAGE_KEYS,
  ROOMS,
  SOCKET_EVENTS,
  TOTAL_STAGES,
} from '../utils/constants';
import {
  categoryLabel,
  departmentShortLabel,
  formatMs,
  formatRadius,
  scorePercent,
  severityLabel,
  statusLabel,
  subcategoryLabel,
  titleFromEnum,
  truncate,
} from '../utils/format';

const STAGE_STATE = {
  PENDING: 'pending',
  RUNNING: 'running',
  DONE: 'done',
  SKIPPED: 'skipped',
  FAILED: 'failed',
};

/** Stage state can only move forward, so a late-arriving poll cannot rewind it. */
const STATE_RANK = {
  pending: 0,
  running: 1,
  skipped: 2,
  done: 3,
  failed: 4,
};

/** How long without a socket event before the poll fallback takes over. */
const STALE_MS = 6000;

function emptyStages() {
  const initial = {};
  for (const key of PIPELINE_STAGE_KEYS) {
    initial[key] = { status: STAGE_STATE.PENDING, ms: null, data: null };
  }
  return initial;
}

function normaliseState(value) {
  const state = String(value || '').toLowerCase();
  if (state === 'done' || state === 'complete' || state === 'completed' || state === 'ok') {
    return STAGE_STATE.DONE;
  }
  if (state === 'failed' || state === 'error') return STAGE_STATE.FAILED;
  if (state === 'skipped' || state === 'skip') return STAGE_STATE.SKIPPED;
  if (state === 'running' || state === 'started' || state === 'active') return STAGE_STATE.RUNNING;
  return STAGE_STATE.PENDING;
}

/** Fold one stage record into the map, never downgrading what we already know. */
function foldStage(map, record) {
  const key = record?.stage || record?.key || record?.name;
  if (!key || !PIPELINE_STAGE_KEYS.includes(key)) return map;

  const incoming = normaliseState(record.status ?? record.state);
  const current = map[key] || { status: STAGE_STATE.PENDING, ms: null, data: null };
  const status = STATE_RANK[incoming] >= STATE_RANK[current.status] ? incoming : current.status;
  const ms = Number.isFinite(Number(record.ms)) ? Number(record.ms) : current.ms;
  const data = record.data ?? current.data;

  if (status === current.status && ms === current.ms && data === current.data) return map;
  return { ...map, [key]: { status, ms, data } };
}

/**
 * Everything before a reported stage must have finished, even if we joined the
 * room too late to see it. Anything still pending becomes `skipped` rather than
 * silently claiming success.
 */
function backfill(map, stageIndex) {
  if (!Number.isFinite(Number(stageIndex))) return map;
  let next = map;
  for (let i = 0; i < Number(stageIndex); i += 1) {
    const key = PIPELINE_STAGE_KEYS[i];
    if (next[key]?.status === STAGE_STATE.PENDING) {
      next = { ...next, [key]: { ...next[key], status: STAGE_STATE.SKIPPED } };
    }
  }
  return next;
}

/** Read whatever shape `GET /api/complaints/:id/status` returns for `processing`. */
function recordsFromProcessing(processing) {
  if (!processing) return [];
  if (Array.isArray(processing)) return processing;
  if (Array.isArray(processing.stages)) return processing.stages;
  if (Array.isArray(processing.progress)) return processing.progress;
  if (processing.stage) {
    return [
      {
        stage: processing.stage,
        status: processing.status ?? processing.stageStatus ?? 'running',
        ms: processing.ms,
        data: processing.data,
        stageIndex: processing.stageIndex,
      },
    ];
  }
  return [];
}

/**
 * Turn a stage's `data` payload into short, human chips. Nothing is invented —
 * every branch only renders a field the worker actually sent.
 */
function describeStage(key, data) {
  if (!data || typeof data !== 'object') return { chips: [], note: '' };
  const chips = [];
  let note = '';

  const push = (label, value) => {
    if (value === null || value === undefined || value === '') return;
    chips.push({ label, value: String(value) });
  };

  if (key === 'transcription') {
    const text = data.text || data.transcript || '';
    if (text) note = truncate(text, 220);
    if (data.language) push('Language', String(data.language).toUpperCase());
    if (Number.isFinite(Number(data.durationSeconds))) {
      push('Audio', `${Math.round(Number(data.durationSeconds))}s`);
    }
    if (data.model) push('Model', data.model);
  }

  if (key === 'classification') {
    if (data.category) push('Category', categoryLabel(data.category));
    if (data.subcategory) push('Type', subcategoryLabel(data.subcategory));
    if (data.severity) push('Severity', severityLabel(data.severity));
    if (data.urgency) push('Urgency', severityLabel(data.urgency));
    if (Number.isFinite(Number(data.confidence))) {
      push('Confidence', scorePercent(data.confidence));
    }
    if (data.method || data.rule) push('Method', titleFromEnum(data.method || data.rule));
  }

  if (key === 'embedding') {
    const dim = data.dim ?? data.dimensions;
    if (Number.isFinite(Number(dim))) push('Vector', `${Number(dim)} dimensions`);
    if (data.model) push('Model', data.model);
    if (Number.isFinite(Number(data.tokens))) push('Tokens', Number(data.tokens));
  }

  if (key === 'duplicate') {
    const candidates = Array.isArray(data.candidates)
      ? data.candidates.length
      : (data.candidateCount ?? data.candidates ?? data.compared);
    if (Number.isFinite(Number(candidates))) {
      push('Compared', `${Number(candidates)} nearby report${Number(candidates) === 1 ? '' : 's'}`);
    }
    if (data.band) push('Verdict', titleFromEnum(data.band));
    if (Number.isFinite(Number(data.finalScore))) push('Best match', scorePercent(data.finalScore));
    const radius = data.radiusMeters ?? data.geoRadiusMeters;
    if (Number.isFinite(Number(radius))) push('Radius', formatRadius(radius));
  }

  if (key === 'routing') {
    const department =
      data.department || data.departmentCode || data.departmentName || data.deptCode;
    if (department) push('Department', departmentShortLabel(department));
    if (data.rule) push('Rule', titleFromEnum(data.rule));
    if (Number.isFinite(Number(data.confidence))) push('Confidence', scorePercent(data.confidence));
    if (data.reason) note = truncate(data.reason, 180);
  }

  if (key === 'persist') {
    if (data.status) push('Filed as', statusLabel(data.status));
    if (data.reference || data.ref) push('Reference', data.reference || data.ref);
  }

  return { chips, note };
}

/**
 * The live view of the AI pipeline. `POST /api/complaints` answers 202 with
 * `{complaintId, status:"PROCESSING", room}`; this component joins that room and
 * renders the six stages as they stream in over `complaint:progress`, then shows
 * whichever terminal outcome arrives — filed, duplicate, or failed.
 *
 * A poll of `GET /api/complaints/:id/status` backs the socket up: it runs once on
 * mount to catch anything emitted before we joined, and takes over whenever the
 * socket is down or has gone quiet.
 *
 * @param {object} props
 * @param {string} props.complaintId
 * @param {string} [props.room] the room name returned by the 202
 * @param {(complaint:object)=>void} [props.onSubmitted]
 * @param {(payload:object)=>void} [props.onDuplicateFound]
 * @param {(payload:object)=>void} [props.onFailed]
 * @param {()=>void} [props.onRetry] resubmit after a hard failure
 * @param {()=>void} [props.onSubmitAnyway] file anyway after a POSSIBLE duplicate
 * @param {()=>void} [props.onReset] start a fresh report
 */
export default function ProcessingTimeline({
  complaintId,
  room,
  onSubmitted,
  onDuplicateFound,
  onFailed,
  onRetry,
  onSubmitAnyway,
  submittingAnyway = false,
  onReset,
  pollMs = 3000,
  className = '',
}) {
  const { isConnected } = useSocket();

  const [stages, setStages] = useState(emptyStages);
  const [outcome, setOutcome] = useState(null);
  const [elapsed, setElapsed] = useState(0);
  const [showRail, setShowRail] = useState(true);

  const startedAt = useRef(Date.now());
  const lastEventAt = useRef(Date.now());

  // Follow the room the API handed back; fall back to the documented name.
  useRoom(room || (complaintId ? ROOMS.complaint(complaintId) : null));

  // A new submission resets the instrument.
  useEffect(() => {
    setStages(emptyStages());
    setOutcome(null);
    setElapsed(0);
    setShowRail(true);
    startedAt.current = Date.now();
    lastEventAt.current = Date.now();
  }, [complaintId]);

  /* ------------------------------------------------------------ wall clock */
  useEffect(() => {
    if (outcome) return undefined;
    const timer = setInterval(() => setElapsed(Date.now() - startedAt.current), 200);
    return () => clearInterval(timer);
  }, [outcome]);

  const matches = useCallback(
    (payload) => {
      const id = payload?.complaintId ?? payload?.id ?? payload?.complaint?.id ?? payload?.complaint?._id;
      if (!id) return true; // room-scoped events may omit the id
      return String(id) === String(complaintId);
    },
    [complaintId],
  );

  /* ------------------------------------------------------- live stage feed */

  useSocketEvent(
    SOCKET_EVENTS.PROGRESS,
    (payload) => {
      if (!payload || !matches(payload)) return;
      lastEventAt.current = Date.now();
      setStages((current) => foldStage(backfill(current, payload.stageIndex), payload));
    },
    Boolean(complaintId),
  );

  useSocketEvent(
    SOCKET_EVENTS.SUBMITTED,
    (payload) => {
      if (!payload || !matches(payload)) return;
      lastEventAt.current = Date.now();
      const complaint = payload.complaint || payload;
      setStages((current) => {
        let next = current;
        for (const key of PIPELINE_STAGE_KEYS) {
          if (next[key].status === STAGE_STATE.PENDING || next[key].status === STAGE_STATE.RUNNING) {
            next = { ...next, [key]: { ...next[key], status: STAGE_STATE.DONE } };
          }
        }
        return next;
      });
      setOutcome({ kind: 'submitted', complaint });
      setShowRail(false);
      onSubmitted?.(complaint);
    },
    Boolean(complaintId),
  );

  useSocketEvent(
    SOCKET_EVENTS.DUPLICATE_FOUND,
    (payload) => {
      if (!payload || !matches(payload)) return;
      lastEventAt.current = Date.now();
      setStages((current) =>
        foldStage(current, { stage: 'duplicate', status: 'done', data: payload }),
      );
      setOutcome({ kind: 'duplicate', payload });
      setShowRail(false);
      onDuplicateFound?.(payload);
    },
    Boolean(complaintId),
  );

  useSocketEvent(
    SOCKET_EVENTS.FAILED,
    (payload) => {
      if (!payload || !matches(payload)) return;
      lastEventAt.current = Date.now();
      if (payload.stage) {
        setStages((current) => foldStage(current, { stage: payload.stage, status: 'failed' }));
      }
      setOutcome({ kind: 'failed', payload });
      onFailed?.(payload);
    },
    Boolean(complaintId),
  );

  /* -------------------------------------------------------- poll fallback */

  useEffect(() => {
    if (!complaintId || outcome) return undefined;

    let cancelled = false;
    const controllers = new Set();

    async function poll() {
      const controller = new AbortController();
      controllers.add(controller);
      try {
        const data = await getProcessingStatus(complaintId, { signal: controller.signal });
        if (cancelled || !data) return;

        const records = recordsFromProcessing(data.processing);
        if (records.length > 0) {
          setStages((current) => {
            let next = current;
            for (const record of records) {
              next = foldStage(backfill(next, record.stageIndex), record);
            }
            return next;
          });
        }

        if (data.status === 'SUBMITTED') {
          const complaint = data.complaint || { id: complaintId, ...data };
          setOutcome({ kind: 'submitted', complaint });
          setShowRail(false);
          onSubmitted?.(complaint);
        } else if (data.status === 'MERGED') {
          const duplicate = data.processing?.duplicate || data.duplicate;
          if (duplicate) {
            setOutcome({ kind: 'duplicate', payload: duplicate });
            setShowRail(false);
            onDuplicateFound?.(duplicate);
          } else {
            setOutcome({ kind: 'merged', complaintId: data.duplicateOf || null });
            setShowRail(false);
          }
        } else if (data.status === 'FAILED') {
          const failure = {
            complaintId,
            stage: data.processing?.stage,
            message: data.processing?.message || data.processing?.error,
          };
          setOutcome({ kind: 'failed', payload: failure });
          onFailed?.(failure);
        }
      } catch {
        // The socket is the primary channel; a failed poll is not worth surfacing.
      } finally {
        controllers.delete(controller);
      }
    }

    // Catch up on anything emitted between the 202 and our room join.
    poll();

    const timer = setInterval(() => {
      if (!isConnected || Date.now() - lastEventAt.current > STALE_MS) poll();
    }, pollMs);

    return () => {
      cancelled = true;
      clearInterval(timer);
      for (const controller of controllers) controller.abort();
      controllers.clear();
    };
    // onSubmitted/onDuplicateFound/onFailed are stable callers by convention.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [complaintId, outcome, isConnected, pollMs]);

  /* ------------------------------------------------------------- derived */

  const doneCount = PIPELINE_STAGE_KEYS.filter((key) =>
    [STAGE_STATE.DONE, STAGE_STATE.SKIPPED].includes(stages[key].status),
  ).length;

  const runningKey = PIPELINE_STAGE_KEYS.find((key) => stages[key].status === STAGE_STATE.RUNNING);
  const failedKey = PIPELINE_STAGE_KEYS.find((key) => stages[key].status === STAGE_STATE.FAILED);

  const pipelineMs = useMemo(
    () =>
      PIPELINE_STAGE_KEYS.reduce(
        (total, key) => total + (Number.isFinite(stages[key].ms) ? stages[key].ms : 0),
        0,
      ),
    [stages],
  );

  const runningStage = PIPELINE_STAGES.find((stage) => stage.key === runningKey);
  const liveLine = outcome
    ? ''
    : runningStage
      ? runningStage.verb
      : doneCount === 0
        ? 'Queued for the pipeline'
        : 'Working';

  const headline = outcome
    ? outcome.kind === 'submitted'
      ? 'Your report is filed'
      : outcome.kind === 'duplicate' || outcome.kind === 'merged'
        ? 'We found a match nearby'
        : 'Processing could not finish'
    : 'Working on your report';

  /** The header is the one place the outcome changes the whole surface tone. */
  const headerTint = !outcome
    ? 'bg-teal-500'
    : outcome.kind === 'submitted'
      ? 'bg-status-resolved/10'
      : outcome.kind === 'failed'
        ? 'bg-status-failed/10'
        : 'bg-status-merged/10';

  return (
    <div className={cn('space-y-4', className)}>
      <section
        className="card overflow-hidden"
        aria-labelledby="cc-pipeline-title"
      >
        {/* ------------------------------------------------------- header */}
        <header className={cn('relative overflow-hidden px-4 py-4 sm:px-6 sm:py-5', headerTint)}>
          {!outcome ? (
            <div className="kolam-dense pointer-events-none absolute inset-0 opacity-20" aria-hidden="true" />
          ) : null}

          <div className="relative flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <p
                className={cn(
                  'eyebrow flex items-center gap-2',
                  outcome ? 'text-stone-500' : 'text-teal-100',
                )}
              >
                {!outcome ? (
                  <span className="relative flex h-2 w-2" aria-hidden="true">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-marigold-300 opacity-80" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-marigold-400" />
                  </span>
                ) : null}
                {outcome ? 'Pipeline complete' : 'Live · AI pipeline'}
              </p>

              <h2
                id="cc-pipeline-title"
                className={cn(
                  'mt-1.5 font-display text-display-sm font-semibold leading-tight tracking-tight',
                  outcome ? 'text-ink' : 'text-white',
                )}
              >
                {headline}
              </h2>

              <p
                className={cn(
                  'mt-1 text-sm leading-relaxed',
                  outcome ? 'text-stone-600' : 'text-teal-100',
                )}
              >
                {outcome
                  ? `Six stages ran in ${formatMs(pipelineMs || elapsed)}.`
                  : 'You can watch each step. Nothing is hidden behind a spinner.'}
              </p>
            </div>

            <div className={cn('text-right', outcome ? 'text-stone-500' : 'text-teal-100')}>
              <p className="data text-[1.35rem] font-semibold leading-none tabular-nums">
                {formatMs(outcome ? pipelineMs || elapsed : elapsed)}
              </p>
              <p className="mt-1 text-micro">
                {doneCount} of {TOTAL_STAGES} stages
              </p>
            </div>
          </div>

          {/* segmented meter — one block per stage */}
          <div className="relative mt-4 flex gap-1" aria-hidden="true">
            {PIPELINE_STAGE_KEYS.map((key) => {
              const state = stages[key].status;
              return (
                <span
                  key={key}
                  className={cn(
                    'h-1.5 flex-1 overflow-hidden rounded-full transition-colors duration-500',
                    state === STAGE_STATE.DONE
                      ? outcome
                        ? 'bg-teal-500'
                        : 'bg-marigold-400'
                      : state === STAGE_STATE.SKIPPED
                        ? outcome
                          ? 'bg-stone-300'
                          : 'bg-white/30'
                        : state === STAGE_STATE.FAILED
                          ? 'bg-status-failed'
                          : state === STAGE_STATE.RUNNING
                            ? 'relative bg-white/25'
                            : outcome
                              ? 'bg-stone-200'
                              : 'bg-white/15',
                  )}
                >
                  {state === STAGE_STATE.RUNNING ? (
                    <span
                      className="block h-full w-full animate-shimmer rounded-full"
                      style={{
                        backgroundImage:
                          'linear-gradient(90deg, rgba(255,255,255,0) 0%, #EFB549 50%, rgba(255,255,255,0) 100%)',
                        backgroundSize: '200% 100%',
                      }}
                    />
                  ) : null}
                </span>
              );
            })}
          </div>

          <p className="sr-only" aria-live="polite">
            {outcome ? headline : `${liveLine}. Stage ${doneCount + 1} of ${TOTAL_STAGES}.`}
          </p>
        </header>

        {/* -------------------------------------------------------- the rail */}
        {outcome ? (
          <button
            type="button"
            onClick={() => setShowRail((current) => !current)}
            aria-expanded={showRail}
            aria-controls="cc-pipeline-rail"
            className="flex w-full items-center justify-between gap-3 border-b border-stone-200 px-4 py-3 text-left text-micro font-semibold text-teal-600 transition hover:bg-teal-50 sm:px-6"
          >
            <span className="flex items-center gap-2">
              <Icon name="layers" size={14} />
              {showRail ? 'Hide' : 'Show'} how this was processed
            </span>
            <Icon name={showRail ? 'chevron-up' : 'chevron-down'} size={14} />
          </button>
        ) : null}

        <ol id="cc-pipeline-rail" className={cn('px-4 py-4 sm:px-6 sm:py-5', !showRail && 'hidden')}>
          {PIPELINE_STAGES.map((stage, index) => {
            const record = stages[stage.key];
            const state = record.status;
            const isLast = index === PIPELINE_STAGES.length - 1;
            const { chips, note } = describeStage(stage.key, record.data);
            const nextState = isLast ? null : stages[PIPELINE_STAGE_KEYS[index + 1]].status;

            return (
              <li key={stage.key} className="relative flex gap-4 pb-5 last:pb-0">
                {/* connector: solid teal behind finished work, a travelling spark
                    while the stage below is being worked on */}
                {!isLast ? (
                  <span
                    className={cn(
                      'absolute left-[15px] top-9 bottom-0 w-[2px] overflow-hidden rounded-full',
                      state === STAGE_STATE.DONE || state === STAGE_STATE.SKIPPED
                        ? 'bg-teal-200'
                        : 'bg-stone-200',
                    )}
                    aria-hidden="true"
                  >
                    {nextState === STAGE_STATE.RUNNING ? (
                      <span className="block h-4 w-full animate-rail-flow bg-status-processing" />
                    ) : null}
                  </span>
                ) : null}

                <StageNode state={state} icon={stage.icon} />

                <div className="min-w-0 flex-1 pt-1">
                  <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                    <h3
                      className={cn(
                        'text-[0.92rem] font-semibold tracking-tight',
                        state === STAGE_STATE.PENDING ? 'text-stone-400' : 'text-ink',
                      )}
                    >
                      {stage.label}
                    </h3>

                    {Number.isFinite(record.ms) ? (
                      <span className="data rounded-full bg-stone-100 px-1.5 py-0.5 text-[0.7rem] text-stone-500">
                        {formatMs(record.ms)}
                      </span>
                    ) : null}

                    {state === STAGE_STATE.SKIPPED ? (
                      <span className="text-[0.7rem] font-semibold uppercase tracking-wider text-stone-400">
                        Not needed
                      </span>
                    ) : null}
                    {state === STAGE_STATE.FAILED ? (
                      <span className="text-[0.7rem] font-semibold uppercase tracking-wider text-status-failed">
                        Failed
                      </span>
                    ) : null}
                  </div>

                  <p
                    className={cn(
                      'mt-0.5 text-[0.83rem] leading-relaxed',
                      state === STAGE_STATE.RUNNING
                        ? 'font-medium text-status-processing'
                        : 'text-stone-500',
                    )}
                  >
                    {state === STAGE_STATE.RUNNING ? (
                      <span className="inline-flex items-center gap-1.5">
                        {stage.verb}
                        <span className="inline-flex gap-0.5" aria-hidden="true">
                          <span className="h-1 w-1 animate-pulse rounded-full bg-status-processing" />
                          <span className="h-1 w-1 animate-pulse rounded-full bg-status-processing [animation-delay:180ms]" />
                          <span className="h-1 w-1 animate-pulse rounded-full bg-status-processing [animation-delay:360ms]" />
                        </span>
                      </span>
                    ) : state === STAGE_STATE.PENDING ? (
                      stage.blurb
                    ) : state === STAGE_STATE.SKIPPED ? (
                      stage.key === 'transcription'
                        ? 'No voice note was attached.'
                        : 'This step was not required for your report.'
                    ) : state === STAGE_STATE.FAILED ? (
                      outcome?.payload?.message || 'This step could not complete.'
                    ) : (
                      stage.blurb
                    )}
                  </p>

                  {/* what the stage actually learned */}
                  {chips.length > 0 ? (
                    <dl className="mt-2 flex flex-wrap gap-1.5">
                      {chips.map((chip) => (
                        <div
                          key={`${stage.key}-${chip.label}`}
                          className="animate-pop-in inline-flex items-baseline gap-1.5 rounded-lg bg-teal-50 px-2 py-1"
                        >
                          <dt className="text-[0.66rem] font-semibold uppercase tracking-wider text-teal-600">
                            {chip.label}
                          </dt>
                          <dd className="text-[0.78rem] font-semibold text-ink">{chip.value}</dd>
                        </div>
                      ))}
                    </dl>
                  ) : null}

                  {note ? (
                    <blockquote className="animate-fade-in mt-2 border-l-2 border-teal-200 pl-3 text-[0.82rem] italic leading-relaxed text-stone-600">
                      {note}
                    </blockquote>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ol>

        {/* ------------------------------------------------------- outcomes */}
        {outcome?.kind === 'submitted' ? (
          <SubmittedPanel complaint={outcome.complaint} onReset={onReset} />
        ) : null}

        {outcome?.kind === 'merged' ? (
          <div className="border-t border-stone-200 px-4 py-4 sm:px-6">
            <p className="text-sm leading-relaxed text-stone-600">
              Your report was merged into an earlier one for the same issue.
            </p>
            {outcome.complaintId ? (
              <Link to={`/complaints/${outcome.complaintId}`} className="btn btn-primary mt-3">
                <Icon name="eye" size={15} />
                View the existing report
              </Link>
            ) : null}
          </div>
        ) : null}

        {outcome?.kind === 'failed' ? (
          <div className="border-t border-stone-200 px-4 py-4 sm:px-6">
            <p className="text-sm leading-relaxed text-stone-600">
              {outcome.payload?.message ||
                'The pipeline stopped before your report could be filed.'}
              {failedKey
                ? ` It failed at the ${(
                    PIPELINE_STAGES.find((stage) => stage.key === failedKey)?.label || failedKey
                  ).toLowerCase()} stage.`
                : ''}
            </p>
            <p className="mt-1.5 text-micro text-stone-500">
              Nothing was lost — your details are still filled in. Sending again reuses them.
            </p>
            <div className="mt-3.5 flex flex-wrap gap-2">
              {onRetry ? (
                <button type="button" onClick={onRetry} className="btn btn-primary">
                  <Icon name="refresh" size={15} />
                  Send it again
                </button>
              ) : null}
              {onReset ? (
                <button type="button" onClick={onReset} className="btn btn-ghost">
                  Start over
                </button>
              ) : null}
            </div>
          </div>
        ) : null}

        {/* connection notice — the poll fallback is doing the work */}
        {!outcome && !isConnected ? (
          <div className="flex items-start gap-2.5 border-t border-stone-200 bg-marigold-50 px-4 py-3 sm:px-6">
            <Icon name="wifi-off" size={15} className="mt-0.5 shrink-0 text-marigold-600" />
            <p className="text-micro leading-relaxed text-stone-600">
              Live updates are unavailable, so we are checking the status every few seconds instead.
              Your report is still being processed.
            </p>
          </div>
        ) : null}
      </section>

      {outcome?.kind === 'duplicate' ? (
        <DuplicateResultCard
          result={outcome.payload}
          onSubmitAnyway={onSubmitAnyway}
          submittingAnyway={submittingAnyway}
          className="animate-slide-up"
        />
      ) : null}
    </div>
  );
}

/** The instrument's node: pending ring, live purple pulse, teal check, red alert. */
function StageNode({ state, icon }) {
  if (state === STAGE_STATE.DONE) {
    return (
      <span
        className="animate-pop-in relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-teal-500 text-white shadow-rail"
        aria-hidden="true"
      >
        <Icon name="check" size={16} strokeWidth={2.4} />
      </span>
    );
  }

  if (state === STAGE_STATE.FAILED) {
    return (
      <span
        className="animate-pop-in relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-status-failed text-white"
        aria-hidden="true"
      >
        <Icon name="alert-triangle" size={15} strokeWidth={2.2} />
      </span>
    );
  }

  if (state === STAGE_STATE.RUNNING) {
    return (
      <span
        className="animate-node-pulse relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-status-processing text-white"
        aria-hidden="true"
      >
        <Icon name={icon} size={15} strokeWidth={2} />
      </span>
    );
  }

  return (
    <span
      className={cn(
        'relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-paper text-stone-300',
        state === STAGE_STATE.SKIPPED
          ? 'border-2 border-dashed border-stone-200'
          : 'border-2 border-stone-200',
      )}
      aria-hidden="true"
    >
      <Icon name={icon} size={14} />
    </span>
  );
}

/** Success view for `complaint:submitted`. */
function SubmittedPanel({ complaint, onReset }) {
  const id = complaint?.id ?? complaint?._id ?? complaint?.complaintId;
  const department = departmentOf(complaint);
  const category = complaint?.category;

  return (
    <div className="border-t border-stone-200 px-4 py-4 sm:px-6 sm:py-5">
      <div className="flex flex-wrap gap-x-6 gap-y-2.5">
        {category ? (
          <div>
            <p className="eyebrow text-stone-400">Filed as</p>
            <p className="mt-0.5 text-[0.9rem] font-semibold text-ink">{categoryLabel(category)}</p>
          </div>
        ) : null}
        {department ? (
          <div>
            <p className="eyebrow text-stone-400">Routed to</p>
            <p className="mt-0.5 text-[0.9rem] font-semibold text-ink">
              {departmentShortLabel(department)}
            </p>
          </div>
        ) : null}
        {complaint?.status ? (
          <div>
            <p className="eyebrow text-stone-400">Status</p>
            <p className="mt-0.5 text-[0.9rem] font-semibold text-ink">
              {statusLabel(complaint.status)}
            </p>
          </div>
        ) : null}
      </div>

      <p className="mt-3.5 text-sm leading-relaxed text-stone-600">
        The department can see it now. You will be notified the moment an officer acknowledges it or
        the status changes.
      </p>

      <div className="mt-4 flex flex-wrap gap-2">
        {id ? (
          <Link to={`/complaints/${id}`} className="btn btn-primary">
            <Icon name="eye" size={15} />
            View your report
          </Link>
        ) : null}
        <Link to="/nearby" className="btn btn-outline">
          <Icon name="map" size={15} />
          See what else is nearby
        </Link>
        {onReset ? (
          <button type="button" onClick={onReset} className="btn btn-ghost">
            <Icon name="plus" size={15} />
            Report another issue
          </button>
        ) : null}
      </div>
    </div>
  );
}
