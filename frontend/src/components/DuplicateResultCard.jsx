import { useState } from 'react';
import { Link } from 'react-router-dom';

import CategoryIcon from './CategoryIcon';
import Icon from './Icon';
import SeverityBadge from './SeverityBadge';
import StatusBadge from './StatusBadge';
import { addSupport } from '../api/community';
import { useToast } from '../contexts/ToastContext';
import { cn } from '../utils/cn';
import {
  addressOf,
  categoryOf,
  complaintId,
  imageUrlOf,
  severityOf,
  statusOf,
  subcategoryOf,
  supportCountOf,
} from '../utils/complaint';
import { DUPLICATE_BANDS } from '../utils/constants';
import {
  categoryLabel,
  compactNumber,
  formatDistance,
  mediaUrl,
  relativeTime,
  scorePercent,
  subcategoryLabel,
  truncate,
} from '../utils/format';

/**
 * The four signals behind `finalScore` (CONTRACT.md section 7). Weights are the
 * documented defaults; the server renormalises over whichever signals it had, so
 * the panel says so rather than pretending the printed weights are exact.
 */
const COMPONENT_META = {
  reranker: {
    label: 'Wording',
    blurb: 'A cross-encoder read both descriptions and judged how alike they are.',
    weight: 0.45,
    icon: 'sparkles',
  },
  hybrid: {
    label: 'Search overlap',
    blurb: 'Keyword and meaning-based search both surfaced this report.',
    weight: 0.2,
    icon: 'search',
  },
  image: {
    label: 'Photo',
    blurb: 'Visual similarity between your photo and theirs.',
    weight: 0.2,
    icon: 'image',
  },
  location: {
    label: 'Proximity',
    blurb: 'How close the two reports are on the ground.',
    weight: 0.15,
    icon: 'map-pin',
  },
};

const COMPONENT_ORDER = ['reranker', 'hybrid', 'image', 'location'];

const BAND_COPY = {
  DUPLICATE: {
    eyebrow: 'Duplicate detected',
    title: 'This looks like the same issue',
    lead:
      'Your report will be merged into the one below so the department sees a single issue with more weight behind it.',
    accent: '#6B5E8A',
    tint: 'bg-status-merged/10',
    text: 'text-status-merged',
    icon: 'copy',
  },
  POSSIBLE: {
    eyebrow: 'Possible match',
    title: 'This might be the same issue — you decide',
    lead:
      'We found a nearby report that could be the same problem. Supporting it is usually faster than filing again, but if yours is different, file it.',
    accent: '#E39A1E',
    tint: 'bg-marigold-100',
    text: 'text-marigold-600',
    icon: 'alert-triangle',
  },
};

/**
 * Shown when the pipeline's duplicate stage finds an existing report nearby.
 * Handles both bands the contract defines: `DUPLICATE` states the outcome,
 * `POSSIBLE` hands the decision to the person reporting.
 *
 * @param {object} props
 * @param {object} props.result  the `complaint:duplicateFound` payload
 * @param {() => void} [props.onSubmitAnyway] file as new (forceCreate) — POSSIBLE only
 * @param {boolean} [props.submittingAnyway]
 * @param {(payload:object) => void} [props.onSupported]
 */
export default function DuplicateResultCard({
  result,
  detailBase = '/complaints',
  onSubmitAnyway,
  submittingAnyway = false,
  onSupported,
  className = '',
}) {
  const toast = useToast();
  const [supported, setSupported] = useState(false);
  const [supporting, setSupporting] = useState(false);
  const [showBreakdown, setShowBreakdown] = useState(false);

  const existing = result?.existing?.complaint || result?.existing || null;
  const band = result?.band === DUPLICATE_BANDS.DUPLICATE ? 'DUPLICATE' : 'POSSIBLE';
  const copy = BAND_COPY[band];

  const existingId = complaintId(existing);
  const category = categoryOf(existing);
  const subcategory = subcategoryOf(existing);
  const image = imageUrlOf(existing);
  const status = statusOf(existing);
  const severity = severityOf(existing);
  const address = addressOf(existing);
  const supportCount = supportCountOf(existing);
  const distance = result?.distanceMeters ?? existing?.distanceMeters ?? null;
  const finalScore = Number(result?.finalScore);
  const components = result?.components || {};
  const available = COMPONENT_ORDER.filter((key) => Number.isFinite(Number(components[key])));

  const href = existingId ? `${detailBase}/${existingId}` : null;

  async function supportExisting() {
    if (!existingId || supporting || supported) return;
    setSupporting(true);
    try {
      const data = await addSupport(existingId);
      setSupported(true);
      onSupported?.(data);
      toast.success(
        'Support added',
        `${compactNumber(data?.supportCount ?? supportCount + 1)} residents have now backed this report.`,
      );
    } catch (caught) {
      toast.error('Could not add your support', caught?.message);
    } finally {
      setSupporting(false);
    }
  }

  return (
    <section
      className={cn('card overflow-hidden', className)}
      aria-labelledby="cc-duplicate-title"
    >
      {/* --------------------------------------------------------- verdict */}
      <header className={cn('relative overflow-hidden px-4 py-4 sm:px-6 sm:py-5', copy.tint)}>
        <div className="kolam pointer-events-none absolute inset-0 opacity-30" aria-hidden="true" />
        <div className="relative flex gap-3.5">
          <span
            className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white"
            style={{ backgroundColor: copy.accent }}
            aria-hidden="true"
          >
            <Icon name={copy.icon} size={18} strokeWidth={2} />
          </span>
          <div className="min-w-0">
            <p className={cn('eyebrow', copy.text)}>{copy.eyebrow}</p>
            <h2
              id="cc-duplicate-title"
              className="mt-1 font-display text-display-sm font-semibold leading-tight tracking-tight text-ink"
            >
              {copy.title}
            </h2>
            <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-stone-600">{copy.lead}</p>
          </div>
        </div>
      </header>

      <div className="grid gap-0 lg:grid-cols-[minmax(0,1fr)_18rem]">
        {/* ------------------------------------------------ existing report */}
        <div className="border-b border-stone-200 p-4 sm:p-5 lg:border-b-0 lg:border-r">
          <p className="eyebrow mb-3 text-stone-400">Already reported nearby</p>

          <div className="flex gap-4">
            <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-xl bg-stone-100 sm:h-28 sm:w-28">
              {image ? (
                <img
                  src={mediaUrl(image)}
                  alt={`Photo from the existing report: ${existing?.title || categoryLabel(category)}`}
                  loading="lazy"
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="kolam flex h-full w-full items-center justify-center">
                  <CategoryIcon category={category} size="md" />
                </div>
              )}
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 text-[0.68rem] font-semibold uppercase tracking-wide text-stone-500">
                <span className="truncate">{categoryLabel(category)}</span>
                {subcategory && subcategory !== category ? (
                  <>
                    <span className="text-stone-300" aria-hidden="true">
                      /
                    </span>
                    <span className="truncate font-medium normal-case tracking-normal">
                      {subcategoryLabel(subcategory)}
                    </span>
                  </>
                ) : null}
              </div>

              <h3 className="mt-1 font-display text-[1.05rem] font-semibold leading-snug tracking-tight text-ink">
                {existing?.title || categoryLabel(category)}
              </h3>

              {existing?.description ? (
                <p className="mt-1.5 text-[0.85rem] leading-relaxed text-stone-600">
                  {truncate(existing.description, 220)}
                </p>
              ) : null}

              <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                <StatusBadge status={status} size="sm" />
                {severity ? <SeverityBadge severity={severity} size="sm" /> : null}
              </div>

              <dl className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-micro text-stone-500">
                {distance !== null && distance !== undefined ? (
                  <div className="flex items-center gap-1.5">
                    <Icon name="map-pin" size={12} className="text-stone-400" />
                    <dt className="sr-only">Distance from you</dt>
                    <dd className="data text-ink">{formatDistance(distance)} away</dd>
                  </div>
                ) : null}
                <div className="flex items-center gap-1.5">
                  <Icon name="support" size={12} className="text-stone-400" />
                  <dt className="sr-only">Residents supporting</dt>
                  <dd className="data text-ink">{compactNumber(supportCount)} supporting</dd>
                </div>
                {existing?.createdAt ? (
                  <div className="flex items-center gap-1.5">
                    <Icon name="clock" size={12} className="text-stone-400" />
                    <dt className="sr-only">Reported</dt>
                    <dd className="data text-ink">{relativeTime(existing.createdAt)}</dd>
                  </div>
                ) : null}
              </dl>

              {address ? (
                <p className="mt-2 flex items-start gap-1.5 text-micro leading-snug text-stone-500">
                  <Icon name="flag" size={12} className="mt-0.5 shrink-0 text-stone-400" />
                  <span>{address}</span>
                </p>
              ) : null}
            </div>
          </div>
        </div>

        {/* --------------------------------------------------- confidence */}
        <div className="bg-surface/60 p-4 sm:p-5">
          <p className="eyebrow mb-3 text-stone-400">Match confidence</p>

          <div className="flex items-center gap-4">
            <ScoreDial score={finalScore} accent={copy.accent} />
            <div className="min-w-0">
              <p className="text-[0.82rem] font-semibold leading-snug text-ink">
                {band === 'DUPLICATE' ? 'Above the 80% merge threshold' : 'Between 55% and 80%'}
              </p>
              <p className="mt-1 text-micro leading-relaxed text-stone-500">
                {available.length > 0
                  ? `Weighted across ${available.length} signal${available.length === 1 ? '' : 's'} the system could measure.`
                  : 'Scored on the signals available for this report.'}
              </p>
            </div>
          </div>

          {result?.reason ? (
            <blockquote className="mt-4 rounded-xl bg-paper px-3.5 py-3 shadow-hair">
              <p className="text-[0.82rem] leading-relaxed text-stone-600">
                <Icon
                  name="info"
                  size={13}
                  className="mr-1.5 inline align-[-2px] text-teal-500"
                />
                {result.reason}
              </p>
            </blockquote>
          ) : null}

          {available.length > 0 ? (
            <div className="mt-4">
              <button
                type="button"
                onClick={() => setShowBreakdown((current) => !current)}
                aria-expanded={showBreakdown}
                aria-controls="cc-duplicate-breakdown"
                className="flex w-full items-center justify-between gap-2 rounded-lg py-1 text-micro font-semibold text-teal-600 transition hover:text-teal-700"
              >
                How this was scored
                <Icon name={showBreakdown ? 'chevron-up' : 'chevron-down'} size={14} />
              </button>

              <dl
                id="cc-duplicate-breakdown"
                className={cn('mt-2 space-y-2.5', !showBreakdown && 'hidden')}
              >
                {available.map((key) => {
                  const meta = COMPONENT_META[key];
                  const value = Math.max(0, Math.min(1, Number(components[key])));
                  return (
                    <div key={key}>
                      <div className="flex items-baseline justify-between gap-2">
                        <dt className="flex items-center gap-1.5 text-micro font-semibold text-stone-600">
                          <Icon name={meta.icon} size={12} className="text-stone-400" />
                          {meta.label}
                          <span className="data font-normal text-stone-400">
                            ×{meta.weight.toFixed(2)}
                          </span>
                        </dt>
                        <dd className="data text-[0.78rem] font-semibold text-ink">
                          {scorePercent(value)}
                        </dd>
                      </div>
                      <div
                        className="mt-1 h-1.5 overflow-hidden rounded-full bg-stone-200"
                        role="img"
                        aria-label={`${meta.label}: ${scorePercent(value)}`}
                      >
                        <span
                          className="block h-full rounded-full transition-[width] duration-700 ease-civic"
                          style={{ width: `${value * 100}%`, backgroundColor: copy.accent }}
                        />
                      </div>
                      <p className="mt-1 text-[0.7rem] leading-snug text-stone-400">{meta.blurb}</p>
                    </div>
                  );
                })}
                <p className="pt-1 text-[0.7rem] leading-snug text-stone-400">
                  Weights are renormalised over the signals available, so a report without a photo
                  is not penalised for it.
                </p>
              </dl>
            </div>
          ) : null}
        </div>
      </div>

      {/* --------------------------------------------------------- actions */}
      <footer className="border-t border-stone-200 px-4 py-4 sm:px-5">
        {supported ? (
          <div className="mb-3 flex items-center gap-2 rounded-xl bg-status-resolved/10 px-3.5 py-2.5 text-[0.83rem] font-semibold text-status-resolved">
            <Icon name="check-circle" size={16} />
            Your support was added to this report.
          </div>
        ) : null}

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={supportExisting}
            disabled={!existingId || supporting || supported}
            className={cn('btn', supported ? 'btn-outline' : 'btn-primary')}
          >
            {supporting ? (
              <>
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                Adding your support
              </>
            ) : supported ? (
              <>
                <Icon name="check" size={15} />
                Supported
              </>
            ) : (
              <>
                <Icon name="support" size={15} strokeWidth={2} />
                Support existing issue
              </>
            )}
          </button>

          {href ? (
            <Link to={href} className="btn btn-outline">
              <Icon name="eye" size={15} />
              View report
            </Link>
          ) : null}

          {href ? (
            <Link to={`${href}?comment=1`} className="btn btn-ghost">
              <Icon name="message" size={15} />
              Join discussion
            </Link>
          ) : null}

          {band === 'POSSIBLE' && onSubmitAnyway ? (
            <button
              type="button"
              onClick={onSubmitAnyway}
              disabled={submittingAnyway}
              className="btn btn-ghost ml-auto text-stone-500 hover:text-ink"
            >
              {submittingAnyway ? (
                <>
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-stone-300 border-t-teal-500" />
                  Filing yours
                </>
              ) : (
                <>
                  <Icon name="plus" size={15} />
                  No, mine is different
                </>
              )}
            </button>
          ) : null}
        </div>

        <p className="mt-2.5 text-micro leading-relaxed text-stone-400">
          {band === 'DUPLICATE'
            ? 'Supporting the existing report is the fastest way to raise its priority with the department.'
            : 'Filing yours creates a separate report. Officers can still merge the two later if they turn out to be the same.'}
        </p>
      </footer>
    </section>
  );
}

/** Circular readout for `finalScore`. */
function ScoreDial({ score, accent }) {
  const value = Number.isFinite(score) ? Math.max(0, Math.min(1, score)) : 0;
  const radius = 30;
  const circumference = 2 * Math.PI * radius;

  return (
    <div className="relative h-[4.75rem] w-[4.75rem] shrink-0">
      <svg viewBox="0 0 72 72" className="h-full w-full -rotate-90" aria-hidden="true">
        <circle cx="36" cy="36" r={radius} fill="none" stroke="#DDE4E1" strokeWidth="7" />
        <circle
          cx="36"
          cy="36"
          r={radius}
          fill="none"
          stroke={accent}
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - value)}
          style={{ transition: 'stroke-dashoffset 900ms cubic-bezier(0.2, 0.8, 0.2, 1)' }}
        />
      </svg>
      <span className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="data text-[1.05rem] font-semibold leading-none text-ink">
          {scorePercent(value)}
        </span>
        <span className="mt-0.5 text-[0.6rem] font-semibold uppercase tracking-wider text-stone-400">
          match
        </span>
      </span>
    </div>
  );
}
