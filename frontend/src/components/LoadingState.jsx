import { cn } from '../utils/cn';

/**
 * Skeletons, not spinners. Every list has a matching shape so the page does not
 * jump when data lands.
 */

export function Skeleton({ className = '' }) {
  return <span className={cn('skeleton block', className)} aria-hidden="true" />;
}

export function CardSkeleton() {
  return (
    <div className="card overflow-hidden p-4">
      <div className="flex gap-3.5">
        <Skeleton className="h-20 w-20 shrink-0 rounded-xl" />
        <div className="min-w-0 flex-1 space-y-2.5">
          <Skeleton className="h-3 w-24 rounded-full" />
          <Skeleton className="h-4 w-4/5" />
          <Skeleton className="h-3 w-3/5" />
          <div className="flex gap-2 pt-1">
            <Skeleton className="h-5 w-20 rounded-full" />
            <Skeleton className="h-5 w-16 rounded-full" />
          </div>
        </div>
      </div>
    </div>
  );
}

export function StatSkeleton() {
  return (
    <div className="card p-4">
      <Skeleton className="h-3 w-20 rounded-full" />
      <Skeleton className="mt-3 h-8 w-16" />
      <Skeleton className="mt-3 h-3 w-24 rounded-full" />
    </div>
  );
}

export function RowSkeleton({ columns = 6 }) {
  return (
    <tr>
      {Array.from({ length: columns }).map((_, index) => (
        <td key={index} className="px-4 py-3.5">
          <Skeleton className={cn('h-3.5', index === 0 ? 'w-44' : 'w-20')} />
        </td>
      ))}
    </tr>
  );
}

export function MapSkeleton({ className = 'h-72' }) {
  return (
    <div className={cn('relative overflow-hidden rounded-2xl bg-stone-200', className)}>
      <div className="kolam absolute inset-0 opacity-50" />
      <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-stone-300/60 to-transparent" />
      <span className="skeleton absolute inset-0" aria-hidden="true" />
    </div>
  );
}

export function TextSkeleton({ lines = 3 }) {
  return (
    <div className="space-y-2">
      {Array.from({ length: lines }).map((_, index) => (
        <Skeleton key={index} className={cn('h-3.5', index === lines - 1 ? 'w-2/3' : 'w-full')} />
      ))}
    </div>
  );
}

/**
 * @param {object} props
 * @param {'cards'|'stats'|'rows'|'map'|'text'|'inline'} [props.variant]
 * @param {number} [props.count]
 * @param {string} [props.label] announced to screen readers while loading
 */
export default function LoadingState({
  variant = 'cards',
  count = 3,
  columns = 6,
  className = '',
  label = 'Loading',
}) {
  const body = () => {
    switch (variant) {
      case 'stats':
        return (
          <div className={cn('grid grid-cols-2 gap-3 lg:grid-cols-4', className)}>
            {Array.from({ length: count }).map((_, index) => (
              <StatSkeleton key={index} />
            ))}
          </div>
        );
      case 'rows':
        return (
          <>
            {Array.from({ length: count }).map((_, index) => (
              <RowSkeleton key={index} columns={columns} />
            ))}
          </>
        );
      case 'map':
        return <MapSkeleton className={className || 'h-72'} />;
      case 'text':
        return (
          <div className={className}>
            <TextSkeleton lines={count} />
          </div>
        );
      case 'inline':
        return (
          <div className={cn('flex items-center gap-2 py-6 text-sm text-stone-500', className)}>
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-teal-200 border-t-teal-500" />
            {label}
          </div>
        );
      default:
        return (
          <div className={cn('space-y-3', className)}>
            {Array.from({ length: count }).map((_, index) => (
              <CardSkeleton key={index} />
            ))}
          </div>
        );
    }
  };

  if (variant === 'rows') return body();

  return (
    <div role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">{label}</span>
      {body()}
    </div>
  );
}
