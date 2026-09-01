import { cn } from '../utils/cn';

/**
 * The mark is a kolam — the geometric dot-and-line drawing made on Chennai
 * doorsteps each morning. Four dots, one continuous loop: a neighbourhood
 * marking its own threshold.
 */
export default function Logo({ size = 34, className = '', showWordmark = true, tone = 'dark' }) {
  const mark = tone === 'light' ? '#FFFFFF' : '#0B5C54';
  const dots = tone === 'light' ? '#E39A1E' : '#E39A1E';

  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        aria-hidden="true"
        focusable="false"
      >
        <g fill={dots}>
          <circle cx="32" cy="14" r="3.2" />
          <circle cx="16" cy="32" r="3.2" />
          <circle cx="48" cy="32" r="3.2" />
          <circle cx="32" cy="50" r="3.2" />
        </g>
        <path
          d="M32 20.5 20.5 32 32 43.5 43.5 32 32 20.5z"
          fill="none"
          stroke={mark}
          strokeWidth="4"
          strokeLinejoin="round"
        />
      </svg>
      {showWordmark ? (
        <span
          className={cn(
            'font-display text-[1.06rem] font-semibold leading-none tracking-tight',
            tone === 'light' ? 'text-white' : 'text-ink',
          )}
        >
          CivicConnect
          <span className={tone === 'light' ? 'text-marigold-300' : 'text-teal-400'}> AI</span>
        </span>
      ) : null}
    </span>
  );
}
