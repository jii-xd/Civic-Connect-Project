import { cn } from '../utils/cn';
import { SEVERITY_META } from '../utils/constants';
import { severityLabel } from '../utils/format';

/**
 * Severity reads as a filled bar chart: one to four rungs, so it is legible at
 * a glance in a dense officer table without depending on colour alone.
 */
export default function SeverityBadge({ severity, size = 'md', showRungs = true, className = '' }) {
  const meta = SEVERITY_META[severity];
  if (!severity) return null;
  const rank = meta?.rank || 0;

  const sizing =
    size === 'sm'
      ? 'px-2 py-0.5 text-[0.68rem] gap-1.5'
      : 'px-2.5 py-1 text-micro gap-2';

  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full font-semibold uppercase tracking-wide',
        meta?.badge || 'bg-stone-200 text-stone-700',
        sizing,
        className,
      )}
    >
      {showRungs ? (
        <span className="flex items-end gap-[2px]" aria-hidden="true">
          {[1, 2, 3, 4].map((rung) => (
            <span
              key={rung}
              className={cn(
                'w-[3px] rounded-sm',
                rung <= rank ? 'bg-current' : 'bg-current opacity-25',
              )}
              style={{ height: `${3 + rung * 1.8}px` }}
            />
          ))}
        </span>
      ) : null}
      {severityLabel(severity)}
    </span>
  );
}
