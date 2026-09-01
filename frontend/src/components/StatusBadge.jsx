import { cn } from '../utils/cn';
import { STATUS_META } from '../utils/constants';
import { statusLabel } from '../utils/format';

/**
 * The status pill. One hue per lifecycle state, identical on every screen —
 * citizens and officers must never have to re-learn what a colour means.
 */
export default function StatusBadge({ status, size = 'md', showDot = true, className = '' }) {
  const meta = STATUS_META[status];
  if (!status) return null;

  const sizing =
    size === 'sm'
      ? 'px-2 py-0.5 text-[0.68rem] gap-1.5'
      : size === 'lg'
        ? 'px-3.5 py-1.5 text-sm gap-2'
        : 'px-2.5 py-1 text-micro gap-1.5';

  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full font-semibold uppercase tracking-wide',
        meta?.badge || 'bg-stone-200 text-stone-700',
        sizing,
        className,
      )}
      title={meta?.blurb}
    >
      {showDot ? (
        <span
          className={cn(
            'h-1.5 w-1.5 shrink-0 rounded-full',
            meta?.dot || 'bg-stone-500',
            status === 'PROCESSING' && 'animate-pulse',
          )}
          aria-hidden="true"
        />
      ) : null}
      {statusLabel(status)}
    </span>
  );
}
