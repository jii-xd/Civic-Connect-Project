import Icon from './Icon';
import { cn } from '../utils/cn';

/**
 * An empty screen is an invitation to act, so every use passes a specific
 * next step rather than a shrug.
 */
export default function EmptyState({
  icon = 'map-pin',
  title,
  message,
  action,
  compact = false,
  className = '',
}) {
  return (
    <div
      className={cn(
        'card-hair relative overflow-hidden text-center',
        compact ? 'px-5 py-8' : 'px-6 py-14',
        className,
      )}
    >
      <div className="kolam pointer-events-none absolute inset-0 opacity-40" aria-hidden="true" />
      <div className="relative mx-auto max-w-sm">
        <span className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-50 text-teal-500">
          <Icon name={icon} size={22} />
        </span>
        <h3 className="font-display text-lg font-semibold tracking-tight text-ink">{title}</h3>
        {message ? <p className="mt-1.5 text-sm leading-relaxed text-stone-500">{message}</p> : null}
        {action ? <div className="mt-5 flex justify-center">{action}</div> : null}
      </div>
    </div>
  );
}
