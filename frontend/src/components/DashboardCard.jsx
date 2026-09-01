import { Link } from 'react-router-dom';

import Icon from './Icon';
import { cn } from '../utils/cn';
import { compactNumber } from '../utils/format';

/**
 * A single figure with its label and, where it helps, a live delta. Used across
 * the citizen home, officer dashboard and admin analytics so a number always
 * looks the same wherever it appears.
 *
 * @param {object} props
 * @param {string} props.label
 * @param {number|string} props.value
 * @param {string} [props.icon]
 * @param {string} [props.hint]      small line under the value
 * @param {string} [props.to]        makes the whole card a link
 * @param {string} [props.accent]    hex used for the icon and rule
 * @param {boolean} [props.live]     shows the live dot
 * @param {number} [props.delta]     recent change, rendered as +n
 */
export default function DashboardCard({
  label,
  value,
  icon,
  hint,
  to,
  accent = '#0B5C54',
  live = false,
  delta = 0,
  loading = false,
  className = '',
}) {
  const body = (
    <>
      <div className="flex items-start justify-between gap-3">
        <span className="eyebrow" style={{ color: accent }}>
          {label}
        </span>
        {icon ? (
          <span
            className="flex h-8 w-8 items-center justify-center rounded-xl"
            style={{ backgroundColor: `${accent}14`, color: accent }}
            aria-hidden="true"
          >
            <Icon name={icon} size={16} />
          </span>
        ) : null}
      </div>

      <div className="mt-3 flex items-end gap-2">
        {loading ? (
          <span className="skeleton block h-8 w-16" aria-hidden="true" />
        ) : (
          <span
            key={String(value)}
            className="stat-num animate-count-roll"
            style={{ color: accent === '#0B5C54' ? undefined : accent }}
          >
            {typeof value === 'number' ? compactNumber(value) : (value ?? '—')}
          </span>
        )}
        {delta > 0 ? (
          <span className="mb-1 inline-flex items-center gap-0.5 rounded-full bg-marigold-50 px-1.5 py-0.5 text-[0.68rem] font-semibold text-marigold-600">
            <Icon name="arrow-up" size={11} />
            {delta}
          </span>
        ) : null}
      </div>

      <div className="mt-2 flex items-center gap-1.5">
        {live ? (
          <span className="relative flex h-1.5 w-1.5" aria-hidden="true">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-teal-400 opacity-70" />
            <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-teal-500" />
          </span>
        ) : null}
        {hint ? <p className="text-micro text-stone-500">{hint}</p> : null}
      </div>
    </>
  );

  const shell = cn('card relative overflow-hidden p-4', to && 'card-interactive', className);

  if (to) {
    return (
      <Link to={to} className={cn(shell, 'block focus-visible:ring-2')}>
        {body}
      </Link>
    );
  }

  return <div className={shell}>{body}</div>;
}
