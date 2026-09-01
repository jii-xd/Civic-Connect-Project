/* eslint-disable react-refresh/only-export-components -- provider and hook ship together */
import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';

const ToastContext = createContext(null);

const DEFAULT_DURATION = { success: 4000, info: 5000, error: 7000 };

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const timers = useRef(new Map());
  const counter = useRef(0);

  const dismiss = useCallback((id) => {
    const timer = timers.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timers.current.delete(id);
    }
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const push = useCallback(
    ({ tone = 'info', title, message, duration, action }) => {
      counter.current += 1;
      const id = `toast-${counter.current}`;
      const life = duration ?? DEFAULT_DURATION[tone] ?? 5000;
      // Keep the stack shallow so a burst of live events cannot bury the page.
      setToasts((current) => [...current.slice(-3), { id, tone, title, message, action }]);
      if (life > 0) {
        timers.current.set(
          id,
          setTimeout(() => dismiss(id), life),
        );
      }
      return id;
    },
    [dismiss],
  );

  const value = useMemo(
    () => ({
      toasts,
      dismiss,
      push,
      success: (title, message, options) => push({ tone: 'success', title, message, ...options }),
      error: (title, message, options) => push({ tone: 'error', title, message, ...options }),
      info: (title, message, options) => push({ tone: 'info', title, message, ...options }),
    }),
    [toasts, dismiss, push],
  );

  return <ToastContext.Provider value={value}>{children}</ToastContext.Provider>;
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) throw new Error('useToast must be used inside <ToastProvider>');
  return context;
}

export default ToastContext;
