import { useCallback, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';

import ComplaintCard from '../components/ComplaintCard';
import EmptyState from '../components/EmptyState';
import ErrorState from '../components/ErrorState';
import Icon from '../components/Icon';
import LoadingState from '../components/LoadingState';
import { myComplaints } from '../api/complaints';
import usePagination from '../hooks/usePagination';
import useSocketEvent from '../hooks/useSocketEvent';
import { cn } from '../utils/cn';
import { complaintId, patchById, replaceById, statusOf } from '../utils/complaint';
import { SOCKET_EVENTS, STATUS } from '../utils/constants';
import { pluralize } from '../utils/format';

const PAGE_LIMIT = 10;
const TERMINAL = [STATUS.RESOLVED, STATUS.CLOSED, STATUS.MERGED];

/**
 * Tabs. `status` is what goes to the API (it accepts a single status per the
 * contract); tabs without one filter the loaded pages in the browser instead.
 */
const TABS = [
  { key: 'active', label: 'Active', status: undefined, icon: 'clock' },
  { key: 'resolved', label: 'Resolved', status: STATUS.RESOLVED, icon: 'check-circle' },
  { key: 'closed', label: 'Closed', status: STATUS.CLOSED, icon: 'archive' },
  { key: 'all', label: 'All', status: undefined, icon: 'list' },
];

export default function MyComplaints() {
  const [tabKey, setTabKey] = useState('active');
  const tab = TABS.find((entry) => entry.key === tabKey) || TABS[0];

  const fetchPage = useCallback(
    ({ page, limit, signal }) => myComplaints({ status: tab.status, page, limit }, { signal }),
    [tab.status],
  );

  const feed = usePagination(fetchPage, {
    limit: PAGE_LIMIT,
    deps: [tab.status || 'ANY'],
  });

  /* -------------------------------------------------------------------- live */
  // The API auto-joins `user:{id}`, so anything about the signed-in resident's
  // own reports lands here without joining a room.
  useSocketEvent(SOCKET_EVENTS.STATUS_CHANGED, (payload) => {
    if (!payload?.complaintId) return;
    feed.setItems((current) =>
      patchById(current, payload.complaintId, {
        status: payload.newStatus,
        updatedAt: payload.at,
      }),
    );
  });

  useSocketEvent(SOCKET_EVENTS.SUBMITTED, (payload) => {
    const complaint = payload?.complaint || payload;
    const id = complaintId(complaint);
    if (!id) return;
    feed.setItems((current) => {
      const known = current.some((item) => complaintId(item) === id);
      return known ? replaceById(current, complaint) : [complaint, ...current];
    });
  });

  useSocketEvent(SOCKET_EVENTS.SUPPORTED, (payload) => {
    if (!payload?.complaintId) return;
    feed.setItems((current) =>
      patchById(current, payload.complaintId, { supportCount: payload.supportCount }),
    );
  });

  /* ----------------------------------------------------------------- derived */
  const visible = useMemo(() => {
    if (tab.key === 'active') {
      return feed.items.filter((item) => !TERMINAL.includes(statusOf(item)));
    }
    return feed.items;
  }, [feed.items, tab.key]);

  const openCount = useMemo(
    () => feed.items.filter((item) => !TERMINAL.includes(statusOf(item))).length,
    [feed.items],
  );

  return (
    <div className="mx-auto max-w-shell px-4 py-6 sm:px-6 sm:py-8">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Your record</p>
          <h1 className="mt-2 font-display text-display-sm font-semibold tracking-tight text-ink">
            My reports
          </h1>
          <p className="mt-1.5 text-micro text-stone-500">
            {feed.total > 0
              ? `${pluralize(feed.total, 'report')} filed${openCount > 0 ? ` · ${openCount} still open` : ''}`
              : 'Everything you have filed, and where each one stands.'}
          </p>
        </div>

        <Link to="/report" className="btn btn-primary btn-sm">
          <Icon name="plus" size={15} />
          New report
        </Link>
      </header>

      {/* --------------------------------------------------------------- tabs */}
      <div
        className="no-scrollbar mt-5 flex gap-1.5 overflow-x-auto rounded-full border border-stone-200 bg-paper p-1 shadow-hair"
        role="tablist"
        aria-label="Filter your reports by state"
      >
        {TABS.map((entry) => (
          <button
            key={entry.key}
            type="button"
            role="tab"
            id={`cc-tab-${entry.key}`}
            aria-selected={tabKey === entry.key}
            aria-controls="cc-my-panel"
            onClick={() => setTabKey(entry.key)}
            className={cn(
              'inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-micro font-semibold transition',
              tabKey === entry.key
                ? 'bg-teal-500 text-white shadow-hair'
                : 'text-stone-500 hover:bg-stone-100 hover:text-ink',
            )}
          >
            <Icon name={entry.icon} size={14} />
            {entry.label}
          </button>
        ))}
      </div>

      {/* --------------------------------------------------------------- list */}
      <div
        id="cc-my-panel"
        role="tabpanel"
        aria-labelledby={`cc-tab-${tabKey}`}
        className="mt-5"
      >
        {feed.isInitialLoading ? (
          <LoadingState variant="cards" count={3} label="Loading your reports" />
        ) : feed.error ? (
          <ErrorState title="Your reports did not load" error={feed.error} onRetry={feed.reload} />
        ) : visible.length === 0 ? (
          <EmptyState
            icon={tab.key === 'active' ? 'check-circle' : 'flag'}
            title={
              feed.items.length === 0
                ? 'Nothing filed yet'
                : tab.key === 'active'
                  ? 'No open reports on this page'
                  : `No ${tab.label.toLowerCase()} reports here`
            }
            message={
              feed.items.length === 0
                ? 'When you report something, it will appear here with its live status.'
                : feed.hasMore
                  ? 'Load more to keep looking through your older reports.'
                  : 'Everything you filed in this group has been dealt with.'
            }
            action={
              feed.items.length === 0 ? (
                <Link to="/report" className="btn btn-primary">
                  <Icon name="camera" size={15} />
                  Report an issue
                </Link>
              ) : feed.hasMore ? (
                <button
                  type="button"
                  onClick={feed.loadMore}
                  className="btn btn-outline"
                  disabled={feed.loadingMore}
                >
                  <Icon
                    name={feed.loadingMore ? 'spinner' : 'chevron-down'}
                    size={15}
                    className={feed.loadingMore ? 'animate-spin' : undefined}
                  />
                  Load more
                </button>
              ) : null
            }
          />
        ) : (
          <>
            <div className="space-y-3">
              {visible.map((complaint) => (
                <ComplaintCard
                  key={complaintId(complaint)}
                  complaint={complaint}
                  showDepartment
                  onSupportChange={(id, next) =>
                    feed.setItems((current) =>
                      patchById(current, id, {
                        supportCount: next.supportCount,
                        hasUpvoted: next.hasUpvoted,
                      }),
                    )
                  }
                />
              ))}
            </div>

            {feed.hasMore ? (
              <div className="mt-5 flex justify-center">
                <button
                  type="button"
                  onClick={feed.loadMore}
                  className="btn btn-outline"
                  disabled={feed.loadingMore}
                >
                  <Icon
                    name={feed.loadingMore ? 'spinner' : 'chevron-down'}
                    size={15}
                    className={feed.loadingMore ? 'animate-spin' : undefined}
                  />
                  {feed.loadingMore ? 'Loading' : 'Load older reports'}
                </button>
              </div>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}
