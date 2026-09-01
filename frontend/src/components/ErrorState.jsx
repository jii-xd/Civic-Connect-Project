import Icon from './Icon';
import { cn } from '../utils/cn';

/**
 * Errors say what happened and what to do next. They never apologise and never
 * leak a stack trace at the reader.
 */
export default function ErrorState({
  title = 'That did not load',
  error,
  onRetry,
  retryLabel = 'Try again',
  compact = false,
  className = '',
}) {
  const message =
    (typeof error === 'string' ? error : error?.message) ||
    'The request did not come back. Check your connection, then try again.';
  const code = typeof error === 'object' ? error?.code : null;

  return (
    <div
      role="alert"
      className={cn(
        'rounded-2xl bg-paper shadow-card',
        compact ? 'p-4' : 'p-6',
        'border-l-[3px] border-status-failed',
        className,
      )}
    >
      <div className="flex gap-3">
        <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-status-failed/10 text-status-failed">
          <Icon name="alert-triangle" size={17} />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="font-display text-[0.98rem] font-semibold tracking-tight text-ink">
            {title}
          </h3>
          <p className="mt-1 text-sm leading-relaxed text-stone-600">{message}</p>
          {code && code !== 'UNKNOWN' ? (
            <p className="data mt-1.5 text-stone-400">{code}</p>
          ) : null}
          {onRetry ? (
            <button type="button" onClick={onRetry} className="btn btn-outline btn-sm mt-3.5">
              <Icon name="refresh" size={14} />
              {retryLabel}
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
