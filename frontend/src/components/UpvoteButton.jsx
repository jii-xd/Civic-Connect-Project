import { useEffect, useRef, useState } from 'react';

import Icon from './Icon';
import { cn } from '../utils/cn';
import { addSupport, removeSupport } from '../api/community';
import { SOCKET_EVENTS } from '../utils/constants';
import { useToast } from '../contexts/ToastContext';
import useSocketEvent from '../hooks/useSocketEvent';

/**
 * "Me too" for a report. The count updates optimistically, then reconciles with
 * the server, and follows `complaint:supported` so a count climbing elsewhere in
 * the city shows up here without a refresh.
 */
export default function UpvoteButton({
  complaintId,
  count = 0,
  hasUpvoted = false,
  size = 'md',
  variant = 'button',
  disabled = false,
  onChange,
  className = '',
}) {
  const toast = useToast();
  const [supportCount, setSupportCount] = useState(Number(count) || 0);
  const [voted, setVoted] = useState(Boolean(hasUpvoted));
  const [pending, setPending] = useState(false);
  const [bump, setBump] = useState(0);
  const ownAction = useRef(false);

  useEffect(() => {
    setSupportCount(Number(count) || 0);
  }, [count, complaintId]);

  useEffect(() => {
    setVoted(Boolean(hasUpvoted));
  }, [hasUpvoted, complaintId]);

  // Live count from anyone, anywhere.
  useSocketEvent(SOCKET_EVENTS.SUPPORTED, (payload) => {
    if (!payload || String(payload.complaintId) !== String(complaintId)) return;
    if (ownAction.current) {
      ownAction.current = false;
      return;
    }
    setSupportCount(Number(payload.supportCount) || 0);
    setBump((value) => value + 1);
  });

  async function toggle(event) {
    event.preventDefault();
    event.stopPropagation();
    if (pending || disabled || !complaintId) return;

    const nextVoted = !voted;
    const previousCount = supportCount;
    ownAction.current = true;
    setVoted(nextVoted);
    setSupportCount(Math.max(0, previousCount + (nextVoted ? 1 : -1)));
    setBump((value) => value + 1);
    setPending(true);

    try {
      const data = nextVoted ? await addSupport(complaintId) : await removeSupport(complaintId);
      const serverCount = Number(data?.supportCount);
      if (Number.isFinite(serverCount)) setSupportCount(serverCount);
      if (typeof data?.hasUpvoted === 'boolean') setVoted(data.hasUpvoted);
      onChange?.({
        supportCount: Number.isFinite(serverCount) ? serverCount : previousCount,
        hasUpvoted: data?.hasUpvoted ?? nextVoted,
      });
    } catch (error) {
      ownAction.current = false;
      setVoted(!nextVoted);
      setSupportCount(previousCount);
      toast.error(
        nextVoted ? 'Could not add your support' : 'Could not remove your support',
        error?.message,
      );
    } finally {
      setPending(false);
    }
  }

  const label = voted ? 'Remove your support' : 'Support this report';

  if (variant === 'compact') {
    return (
      <button
        type="button"
        onClick={toggle}
        disabled={disabled || pending}
        aria-pressed={voted}
        aria-label={label}
        className={cn(
          'relative z-10 inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-micro font-semibold transition',
          voted ? 'bg-teal-500 text-white' : 'bg-stone-100 text-stone-600 hover:bg-teal-50 hover:text-teal-600',
          className,
        )}
      >
        <Icon name="support" size={12} />
        <span key={bump} className="animate-count-roll tabular-nums">
          {supportCount}
        </span>
      </button>
    );
  }

  const sizing = size === 'lg' ? 'px-4 py-3 text-sm' : 'px-3 py-2 text-micro';

  return (
    <button
      type="button"
      onClick={toggle}
      disabled={disabled || pending}
      aria-pressed={voted}
      aria-label={label}
      className={cn(
        'relative z-10 inline-flex select-none items-center gap-2 rounded-full font-semibold transition duration-200 ease-civic active:scale-[0.97] disabled:opacity-60',
        voted
          ? 'bg-teal-500 text-white shadow-card hover:bg-teal-600'
          : 'bg-paper text-teal-600 shadow-hair-strong hover:bg-teal-50',
        sizing,
        className,
      )}
    >
      <Icon name="support" size={size === 'lg' ? 17 : 14} strokeWidth={2} />
      <span key={bump} className="animate-count-roll tabular-nums">
        {supportCount}
      </span>
      <span className={size === 'lg' ? '' : 'sr-only'}>
        {voted ? 'Supported' : 'Me too'}
      </span>
    </button>
  );
}
