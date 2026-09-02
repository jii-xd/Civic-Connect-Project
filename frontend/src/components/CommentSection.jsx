import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import EmptyState from './EmptyState';
import ErrorState from './ErrorState';
import Icon from './Icon';
import { Skeleton } from './LoadingState';
import { listComments, postComment } from '../api/community';
import { useAuth } from '../contexts/AuthContext';
import { useSocket } from '../contexts/SocketContext';
import { useToast } from '../contexts/ToastContext';
import useRoom from '../hooks/useRoom';
import useSocketEvent from '../hooks/useSocketEvent';
import usePagination from '../hooks/usePagination';
import { cn } from '../utils/cn';
import { ROOMS, SOCKET_EVENTS } from '../utils/constants';
import { dateTime, initials, relativeTime, roleLabel } from '../utils/format';

const MAX_LENGTH = 1000;
const TYPING_TTL_MS = 3200;

function commentKey(comment, index) {
  return String(comment?.id ?? comment?._id ?? comment?.createdAt ?? index);
}

function authorOf(comment) {
  return comment?.user || comment?.author || comment?.createdBy || null;
}

function authorName(comment) {
  const author = authorOf(comment);
  return author?.name || author?.fullName || comment?.userName || 'Resident';
}

function authorId(comment) {
  const author = authorOf(comment);
  return String(author?.id ?? author?._id ?? comment?.userId ?? '');
}

function authorRole(comment) {
  const author = authorOf(comment);
  return author?.role || comment?.role || null;
}

/**
 * Public discussion on a report. New comments arrive over `comment:new` and a
 * typing indicator over `comment:typing`, both scoped to the complaint room.
 *
 * @param {object} props
 * @param {string} props.complaintId
 * @param {boolean} [props.autoFocus] focus the composer on mount (Join discussion)
 * @param {(count:number)=>void} [props.onCountChange]
 */
export default function CommentSection({
  complaintId,
  autoFocus = false,
  canComment = true,
  onCountChange,
  className = '',
}) {
  const { user, userId } = useAuth();
  const { emitTyping, isConnected } = useSocket();
  const toast = useToast();

  const [text, setText] = useState('');
  const [posting, setPosting] = useState(false);
  const [typers, setTypers] = useState([]);

  const inputRef = useRef(null);
  const seenIds = useRef(new Set());
  const typingSeen = useRef(new Map());
  const lastTypingSent = useRef(0);

  // The complaint room is reference counted, so joining here is safe even when
  // the detail page has already joined it.
  useRoom(complaintId ? ROOMS.complaint(complaintId) : null);

  const fetchPage = useCallback(
    ({ page, limit, signal }) => listComments(complaintId, { page, limit }, { signal }),
    [complaintId],
  );

  const {
    items: comments,
    setItems,
    total,
    hasMore,
    loading,
    loadingMore,
    isInitialLoading,
    error,
    loadMore,
    reload,
  } = usePagination(fetchPage, { limit: 10, deps: [complaintId], enabled: Boolean(complaintId) });

  // Remember every id we have rendered so a socket echo of our own post, or a
  // comment that also appears on the next page, cannot be shown twice.
  useEffect(() => {
    for (const comment of comments) {
      const id = comment?.id ?? comment?._id;
      if (id) seenIds.current.add(String(id));
    }
  }, [comments]);

  useEffect(() => {
    seenIds.current = new Set();
  }, [complaintId]);

  const count = Math.max(total, comments.length);
  useEffect(() => {
    onCountChange?.(count);
  }, [count, onCountChange]);

  useEffect(() => {
    if (autoFocus && !loading) inputRef.current?.focus();
  }, [autoFocus, loading]);

  /* -------------------------------------------------------------- live feed */

  useSocketEvent(
    SOCKET_EVENTS.COMMENT_NEW,
    (payload) => {
      const incoming = payload?.comment || payload;
      const forThis = String(payload?.complaintId ?? incoming?.complaintId ?? complaintId);
      if (!incoming || forThis !== String(complaintId)) return;

      const id = incoming?.id ?? incoming?._id;
      if (id && seenIds.current.has(String(id))) return;
      if (id) seenIds.current.add(String(id));

      setItems((current) => [incoming, ...current]);

      // Whoever just posted is no longer typing.
      const from = authorId(incoming);
      if (from) {
        typingSeen.current.delete(from);
        setTypers((current) => current.filter((entry) => entry.id !== from));
      }
    },
    Boolean(complaintId),
  );

  useSocketEvent(
    SOCKET_EVENTS.COMMENT_TYPING,
    (payload) => {
      const forThis = String(payload?.complaintId ?? complaintId);
      if (forThis !== String(complaintId)) return;

      const from = String(payload?.userId ?? payload?.user?.id ?? '');
      if (!from || from === String(userId)) return;

      typingSeen.current.set(from, {
        name: payload?.name || payload?.user?.name || 'Someone',
        at: Date.now(),
      });
      setTypers(
        [...typingSeen.current.entries()].map(([id, entry]) => ({ id, name: entry.name })),
      );
    },
    Boolean(complaintId),
  );

  // Typing indicators expire on their own — the server only tells us when
  // someone starts, never when they stop.
  useEffect(() => {
    if (typers.length === 0) return undefined;
    const timer = setInterval(() => {
      const cutoff = Date.now() - TYPING_TTL_MS;
      let changed = false;
      for (const [id, entry] of typingSeen.current.entries()) {
        if (entry.at < cutoff) {
          typingSeen.current.delete(id);
          changed = true;
        }
      }
      if (changed) {
        setTypers(
          [...typingSeen.current.entries()].map(([id, entry]) => ({ id, name: entry.name })),
        );
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [typers.length]);

  const typingLine = useMemo(() => {
    if (typers.length === 0) return '';
    if (typers.length === 1) return `${typers[0].name} is typing`;
    if (typers.length === 2) return `${typers[0].name} and ${typers[1].name} are typing`;
    return `${typers.length} people are typing`;
  }, [typers]);

  /* ---------------------------------------------------------------- compose */

  function onType(next) {
    setText(next.slice(0, MAX_LENGTH));
    // Throttled so one keystroke does not become one packet.
    const now = Date.now();
    if (next.trim() && now - lastTypingSent.current > 1800) {
      lastTypingSent.current = now;
      emitTyping(complaintId);
    }
  }

  async function submit(event) {
    event.preventDefault();
    const body = text.trim();
    if (!body || posting) return;

    setPosting(true);
    try {
      const payload = await postComment(complaintId, body);
      const created = payload?.comment || payload;
      const id = created?.id ?? created?._id;
      if (id && !seenIds.current.has(String(id))) {
        seenIds.current.add(String(id));
        if (created) setItems((current) => [created, ...current]);
      } else if (!id) {
        if (created) setItems((current) => [created, ...current]);
      }
      setText('');
    } catch (caught) {
      toast.error(caught?.message || 'That comment did not post. Try again.');
    } finally {
      setPosting(false);
    }
  }

  const remaining = MAX_LENGTH - text.length;

  return (
    <section className={cn('card overflow-hidden', className)} aria-labelledby="cc-discussion">
      <header className="flex items-center justify-between gap-3 border-b border-stone-200 px-4 py-3.5 sm:px-5">
        <h2 id="cc-discussion" className="flex items-center gap-2 font-display text-lg font-semibold tracking-tight text-ink">
          <Icon name="message" size={17} className="text-teal-500" />
          Discussion
          {count > 0 ? <span className="data text-sm font-medium text-stone-400">{count}</span> : null}
        </h2>
        {isConnected ? (
          <span className="inline-flex items-center gap-1.5 text-micro font-semibold text-teal-600">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-teal-500" aria-hidden="true" />
            Live
          </span>
        ) : null}
      </header>

      {canComment ? (
        <form onSubmit={submit} className="border-b border-stone-200 px-4 py-4 sm:px-5">
          <div className="flex gap-3">
            <Avatar name={user?.name} role={user?.role} />
            <div className="min-w-0 flex-1">
              <label htmlFor="cc-comment" className="sr-only">
                Add a comment
              </label>
              <textarea
                id="cc-comment"
                ref={inputRef}
                value={text}
                onChange={(event) => onType(event.target.value)}
                onKeyDown={(event) => {
                  if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') submit(event);
                }}
                rows={3}
                placeholder="Add what you know — when it started, how bad it is, whether anyone has been out to look."
                className="field resize-y"
                aria-describedby="cc-comment-hint"
              />
              <div className="mt-2 flex items-center justify-between gap-3">
                <p id="cc-comment-hint" className="text-micro text-stone-400">
                  {remaining < 120 ? `${remaining} characters left` : 'Comments are public. Ctrl + Enter to post.'}
                </p>
                <button type="submit" disabled={!text.trim() || posting} className="btn btn-primary btn-sm">
                  {posting ? (
                    <>
                      <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                      Posting
                    </>
                  ) : (
                    <>
                      <Icon name="send" size={14} />
                      Post
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </form>
      ) : null}

      {/* Reserved line so the list does not jump when someone starts typing. */}
      <div className="h-6 px-4 pt-2 sm:px-5" aria-live="polite">
        {typingLine ? (
          <p className="flex items-center gap-2 text-micro font-medium text-stone-500">
            <span className="flex gap-0.5" aria-hidden="true">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-teal-400" />
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-teal-400 [animation-delay:180ms]" />
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-teal-400 [animation-delay:360ms]" />
            </span>
            {typingLine}
          </p>
        ) : null}
      </div>

      <div className="px-4 pb-4 sm:px-5">
        {isInitialLoading ? (
          <div className="space-y-4 py-2" role="status" aria-busy="true">
            <span className="sr-only">Loading comments</span>
            {[0, 1, 2].map((row) => (
              <div key={row} className="flex gap-3">
                <Skeleton className="h-9 w-9 shrink-0 rounded-full" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-3 w-32" />
                  <Skeleton className="h-3 w-full" />
                  <Skeleton className="h-3 w-3/5" />
                </div>
              </div>
            ))}
          </div>
        ) : error ? (
          <ErrorState
            title="Comments would not load"
            error={error}
            onRetry={reload}
            className="my-2"
          />
        ) : comments.length === 0 ? (
          <EmptyState
            icon="message"
            title="No comments yet"
            message="Be the first to add context. Details from neighbours help officers prioritise."
            compact
            className="my-1"
          />
        ) : (
          <>
            <ul className="divide-y divide-stone-100">
              {comments.map((comment, index) => {
                const mine = authorId(comment) && authorId(comment) === String(userId);
                return (
                  <li key={commentKey(comment, index)} className="flex gap-3 py-3.5 animate-fade-in">
                    <Avatar name={authorName(comment)} role={authorRole(comment)} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="text-[0.83rem] font-semibold text-ink">
                          {mine ? 'You' : authorName(comment)}
                        </span>
                        {authorRole(comment) && authorRole(comment) !== 'CITIZEN' ? (
                          <span className="rounded-full bg-teal-50 px-1.5 py-0.5 text-[0.62rem] font-bold uppercase tracking-wider text-teal-600">
                            {roleLabel(authorRole(comment))}
                          </span>
                        ) : null}
                        <time
                          className="data text-stone-400"
                          dateTime={comment?.createdAt || undefined}
                          title={dateTime(comment?.createdAt)}
                        >
                          {relativeTime(comment?.createdAt)}
                        </time>
                      </div>
                      <p className="mt-1 whitespace-pre-wrap break-words text-[0.88rem] leading-relaxed text-stone-600">
                        {comment?.text || comment?.body || ''}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>

            {hasMore ? (
              <button
                type="button"
                onClick={loadMore}
                disabled={loadingMore}
                className="btn btn-ghost btn-sm mt-2 w-full"
              >
                {loadingMore ? 'Loading' : 'Show earlier comments'}
                {!loadingMore ? <Icon name="chevron-down" size={14} /> : null}
              </button>
            ) : null}
          </>
        )}
      </div>
    </section>
  );
}

function Avatar({ name, role }) {
  const staff = role && role !== 'CITIZEN';
  return (
    <span
      className={cn(
        'flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[0.7rem] font-bold uppercase',
        staff ? 'bg-teal-500 text-white' : 'bg-stone-200 text-stone-600',
      )}
      aria-hidden="true"
    >
      {initials(name)}
    </span>
  );
}
