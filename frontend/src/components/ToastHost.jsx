import { createPortal } from 'react-dom';

import Icon from './Icon';
import { cn } from '../utils/cn';
import { useToast } from '../contexts/ToastContext';

const TONES = {
  success: { icon: 'check-circle', accent: 'border-status-resolved', text: 'text-status-resolved' },
  error: { icon: 'alert-triangle', accent: 'border-status-failed', text: 'text-status-failed' },
  info: { icon: 'info', accent: 'border-teal-500', text: 'text-teal-500' },
};

/** Stacked, auto-dismissing notices. Mounted once, next to the router. */
export default function ToastHost() {
  const { toasts, dismiss } = useToast();
  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="pointer-events-none fixed inset-x-0 bottom-0 z-[1400] flex flex-col items-center gap-2 px-3 pb-22 sm:bottom-4 sm:right-4 sm:left-auto sm:items-end sm:pb-0"
      aria-live="polite"
      aria-atomic="false"
    >
      {toasts.map((toast) => {
        const tone = TONES[toast.tone] || TONES.info;
        return (
          <div
            key={toast.id}
            role={toast.tone === 'error' ? 'alert' : 'status'}
            className={cn(
              'pointer-events-auto w-full max-w-sm animate-slide-in-right rounded-2xl border-l-[3px] bg-paper px-4 py-3 shadow-lift',
              tone.accent,
            )}
          >
            <div className="flex items-start gap-3">
              <span className={cn('mt-0.5 shrink-0', tone.text)}>
                <Icon name={tone.icon} size={17} />
              </span>
              <div className="min-w-0 flex-1">
                {toast.title ? (
                  <p className="text-sm font-semibold leading-snug text-ink">{toast.title}</p>
                ) : null}
                {toast.message ? (
                  <p className="mt-0.5 text-micro leading-relaxed text-stone-500">{toast.message}</p>
                ) : null}
                {toast.action ? (
                  <button
                    type="button"
                    onClick={() => {
                      toast.action.onClick?.();
                      dismiss(toast.id);
                    }}
                    className="mt-2 text-micro font-semibold text-teal-500 underline decoration-teal-200 underline-offset-2 hover:text-teal-600"
                  >
                    {toast.action.label}
                  </button>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => dismiss(toast.id)}
                className="-mr-1 -mt-0.5 rounded-full p-1.5 text-stone-400 transition hover:bg-stone-100 hover:text-ink"
                aria-label="Dismiss notification"
              >
                <Icon name="x" size={14} />
              </button>
            </div>
          </div>
        );
      })}
    </div>,
    document.body,
  );
}
