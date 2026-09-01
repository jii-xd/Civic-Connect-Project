import { Link } from 'react-router-dom';

import Icon from '../Icon';
import Logo from '../Logo';
import { cn } from '../../utils/cn';

/**
 * Two-column shell for the three sign-in screens. The left column is the only
 * place in the product that uses the full-bleed teal field, which is what makes
 * arriving at the app feel like walking up to a public office.
 */
export default function AuthShell({
  eyebrow,
  title,
  subtitle,
  points = [],
  footer,
  tone = 'citizen',
  children,
}) {
  const staff = tone === 'staff';

  return (
    <div className="flex min-h-screen bg-surface">
      {/* ---------------------------------------------------------- brand */}
      <aside
        className={cn(
          'relative hidden w-[46%] max-w-[34rem] flex-col justify-between overflow-hidden p-10 lg:flex',
          staff ? 'bg-teal-800' : 'bg-teal-700',
        )}
      >
        <div className="kolam-dense pointer-events-none absolute inset-0 opacity-25" aria-hidden="true" />
        <div
          className="pointer-events-none absolute -bottom-24 -right-24 h-72 w-72 rounded-full bg-marigold-400/20 blur-3xl"
          aria-hidden="true"
        />

        <Link to="/login" className="relative">
          <Logo tone="light" size={38} />
        </Link>

        <div className="relative">
          <p className="eyebrow text-marigold-300">
            {staff ? 'Department workspace' : 'Chennai civic reporting'}
          </p>
          <h2 className="mt-3 max-w-md font-display text-display-md font-semibold leading-[1.05] tracking-tight text-white">
            {staff
              ? 'The queue, the map, and the evidence — in one place.'
              : 'Report a problem once. Watch the city work on it.'}
          </h2>
          <p className="mt-4 max-w-sm text-[0.95rem] leading-relaxed text-teal-100">
            {staff
              ? 'Every report reaching your desk has already been classified, de-duplicated and routed by the pipeline.'
              : 'A photo and a pin is enough. Our pipeline classifies it, checks whether a neighbour already reported it, and routes it to the department that owns the fix.'}
          </p>

          {points.length > 0 ? (
            <ul className="mt-8 space-y-3.5">
              {points.map((point) => (
                <li key={point.title} className="flex gap-3">
                  <span
                    className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/10 text-marigold-300"
                    aria-hidden="true"
                  >
                    <Icon name={point.icon} size={15} />
                  </span>
                  <div>
                    <p className="text-[0.9rem] font-semibold text-white">{point.title}</p>
                    <p className="mt-0.5 text-[0.82rem] leading-relaxed text-teal-200">
                      {point.body}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        <p className="relative text-[0.7rem] leading-relaxed text-teal-300">
          Built on open source and OpenStreetMap. No tracking, no paid map keys.
        </p>
      </aside>

      {/* ----------------------------------------------------------- form */}
      <main id="cc-main" className="flex flex-1 flex-col justify-center px-5 py-10 sm:px-10">
        <div className="mx-auto w-full max-w-[24.5rem]">
          <div className="lg:hidden">
            <Logo size={36} />
          </div>

          <p className="eyebrow mt-8 text-teal-500 lg:mt-0">{eyebrow}</p>
          <h1 className="mt-2 font-display text-display-sm font-semibold leading-tight tracking-tight text-ink">
            {title}
          </h1>
          {subtitle ? (
            <p className="mt-2 text-[0.92rem] leading-relaxed text-stone-500">{subtitle}</p>
          ) : null}

          <div className="mt-7">{children}</div>

          {footer ? <div className="mt-7 text-center text-sm text-stone-500">{footer}</div> : null}
        </div>
      </main>
    </div>
  );
}
