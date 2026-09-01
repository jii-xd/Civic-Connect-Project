import { useEffect } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';

import Icon from './Icon';
import Logo from './Logo';
import { useAuth } from '../contexts/AuthContext';
import { useSocket } from '../contexts/SocketContext';
import { cn } from '../utils/cn';
import { departmentShortLabel, initials, roleLabel } from '../utils/format';

const OFFICER_LINKS = [
  { to: '/officer/dashboard', label: 'Dashboard', icon: 'grid', end: true },
  { to: '/officer/complaints', label: 'Work queue', icon: 'list' },
  { to: '/officer/map', label: 'Field map', icon: 'map' },
];

const ADMIN_LINKS = [
  { to: '/admin/dashboard', label: 'Analytics', icon: 'chart', end: true },
  { to: '/admin/complaints', label: 'All reports', icon: 'list' },
  { to: '/admin/users', label: 'People', icon: 'users' },
  { to: '/admin/departments', label: 'Departments', icon: 'building' },
];

/**
 * Staff navigation. Officers and admins work in this thing all day, so it is
 * denser than the citizen chrome and always shows which department the signed-in
 * officer is acting for — the API scopes every query to it.
 *
 * @param {object} props
 * @param {boolean} props.open      drawer state on small screens
 * @param {() => void} props.onClose
 */
export default function Sidebar({ open = false, onClose, className = '' }) {
  const { user, role, isAdmin, department, logout } = useAuth();
  const { isConnected } = useSocket();
  const navigate = useNavigate();
  const location = useLocation();

  const links = isAdmin ? [...ADMIN_LINKS, ...OFFICER_LINKS] : OFFICER_LINKS;

  // Navigating on a phone closes the drawer.
  useEffect(() => {
    onClose?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname]);

  useEffect(() => {
    if (!open) return undefined;
    function onKeyDown(event) {
      if (event.key === 'Escape') onClose?.();
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  function signOut() {
    logout();
    navigate('/officer/login', { replace: true });
  }

  return (
    <>
      {/* scrim, phones only */}
      {open ? (
        <button
          type="button"
          onClick={onClose}
          aria-label="Close navigation"
          className="fixed inset-0 z-30 bg-ink/40 backdrop-blur-sm lg:hidden"
        />
      ) : null}

      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-40 flex w-64 flex-col bg-teal-700 text-teal-50 transition-transform duration-300 ease-civic lg:translate-x-0',
          open ? 'translate-x-0' : '-translate-x-full',
          className,
        )}
        aria-label="Staff navigation"
      >
        <div className="flex h-16 shrink-0 items-center justify-between gap-2 px-4">
          <Logo tone="light" />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation"
            className="rounded-full p-2 text-teal-200 transition hover:bg-white/10 hover:text-white lg:hidden"
          >
            <Icon name="x" size={18} />
          </button>
        </div>

        {/* who you are acting as */}
        <div className="mx-3 rounded-2xl bg-white/10 px-3.5 py-3">
          <p className="text-[0.62rem] font-bold uppercase tracking-[0.14em] text-teal-200">
            {roleLabel(role)}
          </p>
          <p className="mt-1 truncate text-[0.9rem] font-semibold text-white">
            {department ? departmentShortLabel(department) : 'All departments'}
          </p>
          <p className="mt-0.5 flex items-center gap-1.5 text-[0.7rem] text-teal-200">
            <span
              className={cn(
                'h-1.5 w-1.5 rounded-full',
                isConnected ? 'animate-pulse bg-marigold-300' : 'bg-teal-400',
              )}
              aria-hidden="true"
            />
            {isConnected ? 'Live queue' : 'Reconnecting'}
          </p>
        </div>

        <nav className="mt-4 flex-1 space-y-0.5 overflow-y-auto px-3 pb-4">
          {isAdmin ? (
            <p className="px-2.5 pb-1 pt-2 text-[0.62rem] font-bold uppercase tracking-[0.14em] text-teal-300">
              Administration
            </p>
          ) : null}

          {links.map((link, index) => (
            <div key={link.to}>
              {isAdmin && index === ADMIN_LINKS.length ? (
                <p className="px-2.5 pb-1 pt-4 text-[0.62rem] font-bold uppercase tracking-[0.14em] text-teal-300">
                  Department work
                </p>
              ) : null}
              <NavLink
                to={link.to}
                end={link.end}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-3 rounded-xl px-2.5 py-2.5 text-[0.86rem] font-semibold transition',
                    isActive
                      ? 'bg-white text-teal-700 shadow-card'
                      : 'text-teal-100 hover:bg-white/10 hover:text-white',
                  )
                }
              >
                <Icon name={link.icon} size={17} />
                {link.label}
              </NavLink>
            </div>
          ))}
        </nav>

        <div className="safe-bottom shrink-0 border-t border-white/10 px-3 py-3">
          <div className="flex items-center gap-2.5 px-1.5 pb-2">
            <span
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-marigold-400 text-[0.7rem] font-bold uppercase text-teal-800"
              aria-hidden="true"
            >
              {initials(user?.name)}
            </span>
            <div className="min-w-0">
              <p className="truncate text-[0.82rem] font-semibold text-white">{user?.name}</p>
              <p className="truncate text-[0.7rem] text-teal-200">{user?.email}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={signOut}
            className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-[0.83rem] font-semibold text-teal-100 transition hover:bg-white/10 hover:text-white"
          >
            <Icon name="logout" size={16} />
            Sign out
          </button>
        </div>
      </aside>
    </>
  );
}
