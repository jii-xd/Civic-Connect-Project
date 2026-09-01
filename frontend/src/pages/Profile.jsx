import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';

import ConfirmDialog from '../components/ConfirmDialog';
import ErrorState from '../components/ErrorState';
import Icon from '../components/Icon';
import LoadingState from '../components/LoadingState';
import { myComplaints } from '../api/complaints';
import { useAuth } from '../contexts/AuthContext';
import { CONNECTION, useSocket } from '../contexts/SocketContext';
import { cn } from '../utils/cn';
import { ROLES, STATUS } from '../utils/constants';
import { departmentLabel, initials, roleLabel, shortDate } from '../utils/format';

/** Each tile is one `/complaints/my` count, read from the paginated `total`. */
const COUNTED = [
  { key: 'submitted', status: STATUS.SUBMITTED, label: 'Awaiting triage', icon: 'flag' },
  { key: 'acknowledged', status: STATUS.ACKNOWLEDGED, label: 'Acknowledged', icon: 'eye' },
  { key: 'inProgress', status: STATUS.IN_PROGRESS, label: 'Being fixed', icon: 'wrench' },
  { key: 'resolved', status: STATUS.RESOLVED, label: 'Resolved', icon: 'check-circle' },
  { key: 'closed', status: STATUS.CLOSED, label: 'Closed', icon: 'archive' },
];

export default function Profile() {
  const { user, role, department, isStaff, isAdmin, logout } = useAuth();
  const { isLive, status: socketStatus } = useSocket();
  const navigate = useNavigate();

  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [confirmOut, setConfirmOut] = useState(false);

  const loadStats = useCallback(async (signal) => {
    setLoading(true);
    setError(null);
    try {
      // One tiny request per bucket keeps the counts exact no matter how many
      // reports the resident has filed.
      const [all, ...buckets] = await Promise.all([
        myComplaints({ page: 1, limit: 1 }, { signal }),
        ...COUNTED.map((entry) =>
          myComplaints({ status: entry.status, page: 1, limit: 1 }, { signal }),
        ),
      ]);
      if (signal?.aborted) return;
      const next = { total: Number(all?.total ?? 0) };
      COUNTED.forEach((entry, index) => {
        next[entry.key] = Number(buckets[index]?.total ?? 0);
      });
      next.open = next.submitted + next.acknowledged + next.inProgress;
      setStats(next);
    } catch (caught) {
      if (caught?.code === 'CANCELLED' || signal?.aborted) return;
      setError(caught);
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadStats(controller.signal);
    return () => controller.abort();
  }, [loadStats]);

  function signOut() {
    logout();
    navigate('/login', { replace: true });
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-6 sm:px-6 sm:py-8">
      {/* ------------------------------------------------------------ identity */}
      <section className="card relative overflow-hidden px-4 py-5 sm:px-6 sm:py-6" aria-labelledby="cc-profile-heading">
        <div className="kolam pointer-events-none absolute inset-x-0 top-0 h-24 opacity-50" aria-hidden="true" />

        <div className="relative flex items-start gap-4">
          <span
            className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-teal-500 font-display text-xl font-semibold text-white shadow-hair"
            aria-hidden="true"
          >
            {initials(user?.name)}
          </span>

          <div className="min-w-0 flex-1">
            <h1
              id="cc-profile-heading"
              className="truncate font-display text-[1.5rem] font-semibold tracking-tight text-ink"
            >
              {user?.name || 'Resident'}
            </h1>
            <p className="mt-0.5 truncate text-micro text-stone-500">{user?.email}</p>

            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              <span
                className={cn(
                  'rounded-full px-2.5 py-1 text-micro font-semibold',
                  role === ROLES.ADMIN
                    ? 'bg-status-merged/10 text-status-merged'
                    : role === ROLES.OFFICER
                      ? 'bg-status-acknowledged/10 text-status-acknowledged'
                      : 'bg-teal-50 text-teal-700',
                )}
              >
                {roleLabel(role)}
              </span>
              {isStaff && (department || user?.departmentId) ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-stone-100 px-2.5 py-1 text-micro font-semibold text-stone-600">
                  <Icon name="building" size={12} />
                  {departmentLabel(department || user?.departmentId)}
                </span>
              ) : null}
              {user?.active === false ? (
                <span className="rounded-full bg-status-failed/10 px-2.5 py-1 text-micro font-semibold text-status-failed">
                  Deactivated
                </span>
              ) : null}
            </div>
          </div>
        </div>

        <dl className="relative mt-5 grid gap-3 border-t border-stone-200 pt-4 sm:grid-cols-3">
          <Detail label="Phone" value={user?.phone || 'Not added'} icon="phone" />
          <Detail
            label="Member since"
            value={user?.createdAt ? shortDate(user.createdAt) : '—'}
            icon="calendar"
          />
          <Detail
            label="Live updates"
            value={
              isLive
                ? 'Connected'
                : socketStatus === CONNECTION.CONNECTING || socketStatus === CONNECTION.RECONNECTING
                  ? 'Connecting'
                  : 'Offline'
            }
            icon={isLive ? 'wifi' : 'wifi-off'}
          />
        </dl>
      </section>

      {/* --------------------------------------------------------------- stats */}
      <section className="mt-6" aria-labelledby="cc-stats-heading">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2
            id="cc-stats-heading"
            className="font-display text-[1.2rem] font-semibold tracking-tight text-ink"
          >
            Your civic record
          </h2>
          <Link to="/my-complaints" className="text-micro font-semibold text-teal-600 hover:underline">
            Open my reports
          </Link>
        </div>

        {loading ? (
          <LoadingState variant="stats" count={4} className="mt-4" label="Loading your totals" />
        ) : error ? (
          <ErrorState
            compact
            title="Your totals did not load"
            error={error}
            onRetry={() => loadStats()}
            className="mt-4"
          />
        ) : (
          <>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="card px-4 py-4">
                <p className="eyebrow">Reports filed</p>
                <p className="stat-num mt-1 text-teal-600">{stats.total}</p>
                <p className="mt-1 text-micro text-stone-500">
                  {stats.open > 0
                    ? `${stats.open} still moving through the system`
                    : 'Nothing pending on your side'}
                </p>
              </div>
              <div className="card px-4 py-4">
                <p className="eyebrow">Fixed after your report</p>
                <p className="stat-num mt-1 text-status-resolved">{stats.resolved}</p>
                <p className="mt-1 text-micro text-stone-500">
                  {stats.total > 0
                    ? `${Math.round((stats.resolved / stats.total) * 100)}% of everything you filed`
                    : 'File your first report to start the count'}
                </p>
              </div>
            </div>

            <ul className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
              {COUNTED.map((entry) => (
                <li key={entry.key} className="card-hair px-3 py-3">
                  <Icon name={entry.icon} size={15} className="text-stone-400" />
                  <p className="mt-1.5 font-display text-xl font-semibold text-ink">
                    {stats[entry.key]}
                  </p>
                  <p className="mt-0.5 text-micro leading-tight text-stone-500">{entry.label}</p>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      {/* --------------------------------------------------------------- desks */}
      {isStaff ? (
        <section className="card-hair mt-6 px-4 py-4" aria-labelledby="cc-desk-heading">
          <h2
            id="cc-desk-heading"
            className="font-display text-[1.05rem] font-semibold tracking-tight text-ink"
          >
            Staff desk
          </h2>
          <p className="mt-1 text-micro leading-relaxed text-stone-500">
            You also have a work queue. This page is your resident view.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link to="/officer/dashboard" className="btn btn-outline btn-sm">
              <Icon name="grid" size={14} />
              Officer dashboard
            </Link>
            {isAdmin ? (
              <Link to="/admin/dashboard" className="btn btn-outline btn-sm">
                <Icon name="chart" size={14} />
                Admin dashboard
              </Link>
            ) : null}
          </div>
        </section>
      ) : null}

      {/* -------------------------------------------------------------- signout */}
      <section className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-paper px-4 py-4">
        <div>
          <p className="text-sm font-semibold text-ink">Sign out of CivicConnect</p>
          <p className="mt-0.5 text-micro text-stone-500">
            Your reports stay exactly where they are.
          </p>
        </div>
        <button type="button" onClick={() => setConfirmOut(true)} className="btn btn-danger btn-sm">
          <Icon name="logout" size={14} />
          Sign out
        </button>
      </section>

      <ConfirmDialog
        open={confirmOut}
        title="Sign out?"
        message="You will need your email and password to get back in."
        confirmLabel="Sign out"
        cancelLabel="Stay signed in"
        tone="danger"
        onConfirm={signOut}
        onCancel={() => setConfirmOut(false)}
      />
    </div>
  );
}

function Detail({ label, value, icon }) {
  return (
    <div>
      <dt className="flex items-center gap-1.5 text-[0.66rem] font-semibold uppercase tracking-wide text-stone-400">
        <Icon name={icon} size={12} />
        {label}
      </dt>
      <dd className="mt-1 text-[0.88rem] font-semibold text-ink">{value}</dd>
    </div>
  );
}
