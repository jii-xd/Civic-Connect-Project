import { Link } from 'react-router-dom';

import CategoryIcon from './CategoryIcon';
import Icon from './Icon';
import SeverityBadge from './SeverityBadge';
import StatusBadge from './StatusBadge';
import UpvoteButton from './UpvoteButton';
import { cn } from '../utils/cn';
import {
  addressOf,
  categoryOf,
  commentCountOf,
  complaintId,
  departmentOf,
  distanceOf,
  imageUrlOf,
  severityOf,
  statusOf,
  subcategoryOf,
  supportCountOf,
} from '../utils/complaint';
import {
  categoryLabel,
  departmentShortLabel,
  formatDistance,
  mediaUrl,
  relativeTime,
  statusHex,
  subcategoryLabel,
  truncate,
} from '../utils/format';

/**
 * One report in a list. The whole card is a link; the support control sits above
 * it so tapping the count does not open the report.
 *
 * @param {object} props
 * @param {object} props.complaint
 * @param {string} [props.to]         explicit destination
 * @param {string} [props.detailBase] route prefix, e.g. `/officer/complaints`
 * @param {boolean} [props.showSupport]
 * @param {boolean} [props.showDepartment]
 * @param {boolean} [props.isNew]     highlights a card that arrived live
 */
export default function ComplaintCard({
  complaint,
  to,
  detailBase = '/complaints',
  showSupport = true,
  showDepartment = false,
  isNew = false,
  onSupportChange,
  className = '',
}) {
  const id = complaintId(complaint);
  const category = categoryOf(complaint);
  const subcategory = subcategoryOf(complaint);
  const status = statusOf(complaint);
  const severity = severityOf(complaint);
  const image = imageUrlOf(complaint);
  const distance = distanceOf(complaint);
  const department = departmentOf(complaint);
  const address = addressOf(complaint);
  const comments = commentCountOf(complaint);
  const title = complaint?.title || categoryLabel(category);
  const href = to || `${detailBase}/${id}`;

  return (
    <article
      className={cn(
        'card-interactive group relative overflow-hidden',
        isNew && 'ring-2 ring-marigold-300',
        className,
      )}
    >
      {isNew ? (
        <span className="absolute right-3 top-3 z-10 rounded-full bg-marigold-400 px-2 py-0.5 text-[0.62rem] font-bold uppercase tracking-wider text-teal-800">
          Just now
        </span>
      ) : null}

      <Link
        to={href}
        className="absolute inset-0 z-0 rounded-2xl"
        aria-label={`Open report: ${title}`}
      />

      <div className="pointer-events-none flex gap-3.5 p-3.5">
        {/* Thumbnail, or the category glyph on a tinted tile when there is no photo */}
        <div className="relative h-[5.25rem] w-[5.25rem] shrink-0 overflow-hidden rounded-xl bg-stone-100">
          {image ? (
            <img
              src={mediaUrl(image)}
              alt=""
              loading="lazy"
              decoding="async"
              className="h-full w-full object-cover transition duration-500 ease-civic group-hover:scale-[1.04]"
            />
          ) : (
            <div className="kolam flex h-full w-full items-center justify-center">
              <CategoryIcon category={category} size="md" />
            </div>
          )}
          <span
            className="absolute inset-x-0 bottom-0 h-1"
            style={{ backgroundColor: statusHex(status) }}
            aria-hidden="true"
          />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 text-[0.68rem] font-semibold uppercase tracking-wide text-stone-500">
            <span className="truncate">{categoryLabel(category)}</span>
            {subcategory && subcategory !== category ? (
              <>
                <span className="text-stone-300" aria-hidden="true">
                  /
                </span>
                <span className="truncate font-medium normal-case tracking-normal text-stone-500">
                  {subcategoryLabel(subcategory)}
                </span>
              </>
            ) : null}
          </div>

          <h3 className="mt-1 font-display text-[1.02rem] font-semibold leading-snug tracking-tight text-ink">
            <span className="line-clamp-2">{title}</span>
          </h3>

          {complaint?.description ? (
            <p className="mt-1 line-clamp-2 text-[0.83rem] leading-relaxed text-stone-500">
              {truncate(complaint.description, 150)}
            </p>
          ) : null}

          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            <StatusBadge status={status} size="sm" />
            <SeverityBadge severity={severity} size="sm" />
            {showDepartment && department ? (
              <span className="inline-flex max-w-[11rem] items-center gap-1 rounded-full bg-stone-100 px-2 py-0.5 text-[0.68rem] font-semibold text-stone-600">
                <Icon name="building" size={11} />
                <span className="truncate">{departmentShortLabel(department)}</span>
              </span>
            ) : null}
          </div>

          <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-micro text-stone-400">
            <span className="data">{relativeTime(complaint?.createdAt)}</span>
            {distance !== null ? (
              <span className="data inline-flex items-center gap-1">
                <Icon name="map-pin" size={11} />
                {formatDistance(distance)}
              </span>
            ) : address ? (
              <span className="inline-flex min-w-0 items-center gap-1">
                <Icon name="map-pin" size={11} />
                <span className="truncate">{truncate(address, 42)}</span>
              </span>
            ) : null}
            {comments > 0 ? (
              <span className="data inline-flex items-center gap-1">
                <Icon name="message" size={11} />
                {comments}
              </span>
            ) : null}
          </div>
        </div>

        {showSupport ? (
          <div className="pointer-events-auto flex shrink-0 flex-col items-end justify-start">
            <UpvoteButton
              complaintId={id}
              count={supportCountOf(complaint)}
              hasUpvoted={Boolean(complaint?.hasUpvoted)}
              variant="compact"
              onChange={(next) => onSupportChange?.(id, next)}
            />
          </div>
        ) : null}
      </div>
    </article>
  );
}
