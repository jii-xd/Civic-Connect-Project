import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';

import EmptyState from './EmptyState';
import ErrorState from './ErrorState';
import Icon from './Icon';
import { Skeleton } from './LoadingState';
import { listNotifications, markAllRead, markRead } from '../api/notifications';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import useRoom from '../hooks/useRoom';
import usePagination from '../hooks/usePagination';
import useSocketEvent from '../hooks/useSocketEvent';
import { cn } from '../utils/cn';
import { ROOMS, SOCKET_EVENTS } from '../utils/constants';
import { dateTime, relativeTime } from '../utils/format';

/** Notification `type` is free-form in the contract, so match on keywords. */
function iconFor(type) {
  const value = String(type || '').toUpperCase();
  if (value.includes('COMMENT')) return 'message';
  if (value.includes('SUPPORT') || value.includes('UPVOTE')) return 'support';
  if (value.includes('RESOLVE')) return 'check-circle';
  if (value.includes('DUPLICATE') || value.includes('MERGE')) return 'copy';
  if (value.includes('ASSIGN') || value.includes('ROUT')) return 'route';
  if (value.includes('STATUS')) return 'refresh';
  if (value.includes('FAIL')) return 'alert-triangle';
  return 'bell';
}

function idOf(notification) {
  return notification?.id ?? notification?._id ?? null;
}

function isUnread(notification) {
  if (typeof notification?.read === 'boolean') return !notification.read;
  if (typeof notification?.isRead === 'boolean') return !notification.isRead;
  return !notification?.readAt;
}

function targetOf(notification) {
  const complaint =
    notification?.complaintId ?? notification?.complaint?.id ?? notification?.complaint?._id;
  return complaint ? `/complaints/${complaint}` : null;
}

/**
 * Notifications, live over `notification:new`.
 *
 * @param {object} props
 * @param {'popover'|'page'} [props.variant]
 * @param {string} [props.detailBase] where a notification about a report links to
 */
export default function NotificationPanel({ variant = 'popover', detailBase = '/complaints', className = '' }) {
  const { userId, isAuthenticated } = useAuth();
  const toast = useToast();

  const [open, setOpen] = useState(variant === 'page');
  const [unread, setUnread] = useState(0);
  const [marking, setMarking] = useState(false);

  const wrapperRef = useRef(null);
  const triggerRef = useRef(null);

  // The server addresses a person through their own room.
  useRoom(userId ? ROOMS.user(userId) : null);

  const enabled = isAuthenticated && (variant === 'page' || open);

  const fetchPage = useCallback(
    ({ page, limit, signal }) => listNotifications({ page, limit }, { signal }),
    [],
  );

  const {
    items,
    setItems,
    total,
    hasMore,
    meta,
    loadingMore,
    isInitialLoading,
    error,
    loadMore,
    reload,
  } = usePagination(fetchPage, { limit: variant === 'page' ? 20 : 8, deps: [], enabled });

  // The list payload carries the authoritative unread count.
  useEffect(() => {
    const count = Number(meta?.unreadCount);
    if (Number.isFinite(count)) setUnread(count);
  }, [meta]);

  /* ------------------------------------------------------------ live feed */
  useSocketEvent(
    SOCKET_EVENTS.NOTIFICATION_NEW,
    (payload) => {
      const notification = payload?.notification || payload;
      if (!notification) return;

      const count = Number(payload?.unreadCount);
      setUnread((current) => (Number.isFinite(count) ? count : current + 1));

      setItems((current) => {
        const id = idOf(notification);
        if (id && current.some((entry) => String(idOf(entry)) === String(id))) return current;
        return [notification, ...current];
      });
    },
    isAuthenticated,
  );

  /* ------------------------------------------------- popover open/close */
  useEffect(() => {
    if (variant !== 'popover' || !open) return undefined;

    function onPointerDown(event) {
      if (!wrapperRef.current?.contains(event.target)) setOpen(false);
    }
    function onKeyDown(event) {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    }

    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [variant, open]);

  /* -------------------------------------------------------------- actions */

  async function openNotification(notification) {
    const id = idOf(notification);
    if (!id || !isUnread(notification)) return;
    setItems((current) =>
      current.map((entry) =>
        String(idOf(entry)) === String(id) ? { ...entry, read: true, isRead: true } : entry,
      ),
    );
    setUnread((current) => Math.max(0, current - 1));
    try {
      await markRead(id);
    } catch {
      // The badge self-corrects on the next fetch; do not interrupt navigation.
    }
  }

  async function readEverything() {
    if (marking || unread === 0) return;
    setMarking(true);
    try {
      await markAllRead();
      setItems((current) => current.map((entry) => ({ ...entry, read: true, isRead: true })));
      setUnread(0);
    } catch (caught) {
      toast.error('Could not mark everything read', caught?.message);
    } finally {
      setMarking(false);
    }
  }

  const list = (
    <>
      {isInitialLoading ? (
        <div className="space-y-3 p-4" role="status" aria-busy="true">
          <span className="sr-only">Loading notifications</span>
          {[0, 1, 2, 3].map((row) => (
            <div key={row} className="flex gap-3">
              <Skeleton className="h-8 w-8 shrink-0 rounded-xl" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-3 w-2/3" />
                <Skeleton className="h-3 w-full" />
              </div>
            </div>
          ))}
        </div>
      ) : error ? (
        <ErrorState
          title="Notifications would not load"
          error={error}
          onRetry={reload}
          compact
          className="m-3"
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon="bell"
          title="Nothing yet"
          message="When an officer acknowledges one of your reports, or someone comments on it, it shows up here."
          compact
          className={variant === 'popover' ? 'm-3' : ''}
        />
      ) : (
        <>
          <ul className={cn('divide-y divide-stone-100', variant === 'page' && 'card overflow-hidden')}>
            {items.map((notification, index) => {
              const unreadEntry = isUnread(notification);
              const href = targetOf(notification);
              const complaintPath = href
                ? href.replace('/complaints', detailBase)
                : null;

              const body = (
                <>
                  <span
                    className={cn(
                      'mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl',
                      unreadEntry ? 'bg-teal-500 text-white' : 'bg-stone-100 text-stone-500',
                    )}
                    aria-hidden="true"
                  >
                    <Icon name={iconFor(notification?.type)} size={15} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline gap-2">
                      <span
                        className={cn(
                          'truncate text-[0.86rem]',
                          unreadEntry ? 'font-semibold text-ink' : 'font-medium text-stone-600',
                        )}
                      >
                        {notification?.title || 'Update on your report'}
                      </span>
                      <time
                        className="data ml-auto shrink-0 text-stone-400"
                        dateTime={notification?.createdAt || undefined}
                        title={dateTime(notification?.createdAt)}
                      >
                        {relativeTime(notification?.createdAt)}
                      </time>
                    </span>
                    {notification?.message || notification?.body ? (
                      <span className="mt-0.5 block text-[0.8rem] leading-relaxed text-stone-500">
                        {notification.message || notification.body}
                      </span>
                    ) : null}
                  </span>
                  {unreadEntry ? (
                    <span
                      className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-marigold-400"
                      aria-label="Unread"
                    />
                  ) : null}
                </>
              );

              return (
                <li
                  key={String(idOf(notification) ?? index)}
                  className={cn(unreadEntry && 'bg-teal-50/40')}
                >
                  {complaintPath ? (
                    <Link
                      to={complaintPath}
                      onClick={() => {
                        openNotification(notification);
                        if (variant === 'popover') setOpen(false);
                      }}
                      className="flex gap-3 px-4 py-3 transition hover:bg-stone-50"
                    >
                      {body}
                    </Link>
                  ) : (
                    <button
                      type="button"
                      onClick={() => openNotification(notification)}
                      className="flex w-full gap-3 px-4 py-3 text-left transition hover:bg-stone-50"
                    >
                      {body}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>

          {hasMore ? (
            <div className={cn(variant === 'page' ? 'mt-3' : 'border-t border-stone-100 p-2')}>
              <button
                type="button"
                onClick={loadMore}
                disabled={loadingMore}
                className="btn btn-ghost btn-sm w-full"
              >
                {loadingMore ? 'Loading' : 'Load older'}
              </button>
            </div>
          ) : null}
        </>
      )}
    </>
  );

  /* ------------------------------------------------------------ page mode */
  if (variant === 'page') {
    return (
      <div className={className}>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-stone-500">
            {total > 0 ? `${total} notification${total === 1 ? '' : 's'}` : 'Your activity feed'}
            {unread > 0 ? <span className="font-semibold text-ink"> · {unread} unread</span> : null}
          </p>
          {unread > 0 ? (
            <button
              type="button"
              onClick={readEverything}
              disabled={marking}
              className="btn btn-outline btn-sm"
            >
              <Icon name="check" size={14} />
              {marking ? 'Marking' : 'Mark all read'}
            </button>
          ) : null}
        </div>
        {list}
      </div>
    );
  }

  /* --------------------------------------------------------- popover mode */
  return (
    <div ref={wrapperRef} className={cn('relative', className)}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((current) => !current)}
        aria-expanded={open}
        aria-haspopup="true"
        aria-label={unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'}
        className="relative flex h-10 w-10 items-center justify-center rounded-full text-stone-600 transition hover:bg-stone-100 hover:text-ink"
      >
        <Icon name="bell" size={19} />
        {unread > 0 ? (
          <span className="absolute -right-0.5 -top-0.5 flex min-w-[1.15rem] items-center justify-center rounded-full bg-marigold-400 px-1 text-[0.62rem] font-bold text-teal-800 shadow-hair">
            {unread > 99 ? '99+' : unread}
          </span>
        ) : null}
      </button>

      {open ? (
        <div
          className="animate-pop-in absolute right-0 z-40 mt-2 w-[min(23rem,calc(100vw-1.5rem))] overflow-hidden rounded-2xl bg-paper shadow-lift"
          role="region"
          aria-label="Notifications"
        >
          <div className="flex items-center justify-between gap-3 border-b border-stone-200 px-4 py-3">
            <h2 className="font-display text-[0.98rem] font-semibold tracking-tight text-ink">
              Notifications
            </h2>
            {unread > 0 ? (
              <button
                type="button"
                onClick={readEverything}
                disabled={marking}
                className="text-micro font-semibold text-teal-600 transition hover:text-teal-700"
              >
                {marking ? 'Marking' : 'Mark all read'}
              </button>
            ) : null}
          </div>

          <div className="max-h-[26rem] overflow-y-auto">{list}</div>

          <div className="border-t border-stone-200 p-2">
            <Link
              to="/notifications"
              onClick={() => setOpen(false)}
              className="btn btn-ghost btn-sm w-full"
            >
              See all notifications
              <Icon name="arrow-right" size={14} />
            </Link>
          </div>
        </div>
      ) : null}
    </div>
  );
}
