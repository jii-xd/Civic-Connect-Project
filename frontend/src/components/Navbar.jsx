import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';

import Icon from './Icon';
import Logo from './Logo';
import NotificationPanel from './NotificationPanel';
import { useAuth } from '../contexts/AuthContext';
import { useSocket } from '../contexts/SocketContext';
import { cn } from '../utils/cn';
import { initials } from '../utils/format';

const PRIMARY_LINKS = [
  { to: '/home', label: 'Home', icon: 'home' },
  { to: '/nearby', label: 'Nearby', icon: 'map' },
  { to: '/my-complaints', label: 'My reports', icon: 'list' },
];

/**
 * Citizen chrome: a slim bar on desktop, and on a phone the same bar plus a
 * thumb-reachable tab strip with reporting at its centre — the one action the
 * product exists for.
 */
export default function Navbar() {
  const { user, isAuthenticated, logout } = useAuth();
  const { isConnected } = useSocket();
  const navigate = useNavigate();
  const location = useLocation();

  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);

  // Any navigation closes the account menu.
  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!menuOpen) return undefined;
    function onPointerDown(event) {
      if (!menuRef.current?.contains(event.target)) setMenuOpen(false);
    }
    function onKeyDown(event) {
      if (event.key === 'Escape') setMenuOpen(false);
    }
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  function signOut() {
    logout();
    navigate('/login', { replace: true });
  }

  return (
    <>
      <a
        href="#cc-main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-teal-500 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Skip to content
      </a>

      <header className="sticky top-0 z-30 border-b border-stone-200/80 bg-paper/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-shell items-center gap-3 px-4 sm:px-6">
          <Link to={isAuthenticated ? '/home' : '/login'} className="shrink-0 rounded-lg">
            <Logo />
          </Link>

          <nav aria-label="Main" className="ml-6 hidden items-center gap-1 md:flex">
            {PRIMARY_LINKS.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                className={({ isActive }) =>
                  cn(
                    'relative rounded-full px-3.5 py-2 text-[0.86rem] font-semibold transition',
                    isActive
                      ? 'bg-teal-50 text-teal-600'
                      : 'text-stone-500 hover:bg-stone-100 hover:text-ink',
                  )
                }
              >
                {link.label}
              </NavLink>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-1.5 sm:gap-2.5">
            {isAuthenticated ? (
              <span
                className="hidden items-center gap-1.5 rounded-full bg-stone-100 px-2.5 py-1 text-[0.68rem] font-semibold text-stone-500 lg:inline-flex"
                title={
                  isConnected
                    ? 'Connected — updates arrive as they happen'
                    : 'Reconnecting to live updates'
                }
              >
                <span
                  className={cn(
                    'h-1.5 w-1.5 rounded-full',
                    isConnected ? 'animate-pulse bg-status-resolved' : 'bg-marigold-400',
                  )}
                  aria-hidden="true"
                />
                {isConnected ? 'Live' : 'Reconnecting'}
              </span>
            ) : null}

            <Link to="/report" className="btn btn-accent btn-sm hidden sm:inline-flex">
              <Icon name="plus" size={15} strokeWidth={2.2} />
              Report an issue
            </Link>

            {isAuthenticated ? <NotificationPanel /> : null}

            {isAuthenticated ? (
              <div ref={menuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setMenuOpen((current) => !current)}
                  aria-expanded={menuOpen}
                  aria-haspopup="true"
                  className="flex h-10 items-center gap-2 rounded-full pl-1 pr-1 transition hover:bg-stone-100 sm:pr-2.5"
                >
                  <span
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-teal-500 text-[0.7rem] font-bold uppercase text-white"
                    aria-hidden="true"
                  >
                    {initials(user?.name)}
                  </span>
                  <span className="hidden max-w-[8rem] truncate text-[0.83rem] font-semibold text-ink sm:block">
                    {user?.name || 'Account'}
                  </span>
                  <Icon name="chevron-down" size={14} className="hidden text-stone-400 sm:block" />
                </button>

                {menuOpen ? (
                  <div
                    className="animate-pop-in absolute right-0 z-40 mt-2 w-56 overflow-hidden rounded-2xl bg-paper py-1.5 shadow-lift"
                    role="menu"
                  >
                    <div className="border-b border-stone-100 px-3.5 pb-2.5 pt-1.5">
                      <p className="truncate text-[0.86rem] font-semibold text-ink">
                        {user?.name}
                      </p>
                      <p className="truncate text-micro text-stone-500">{user?.email}</p>
                    </div>
                    <Link
                      to="/profile"
                      role="menuitem"
                      className="flex items-center gap-2.5 px-3.5 py-2.5 text-[0.86rem] font-medium text-stone-600 transition hover:bg-stone-50 hover:text-ink"
                    >
                      <Icon name="user" size={15} className="text-stone-400" />
                      Your profile
                    </Link>
                    <Link
                      to="/my-complaints"
                      role="menuitem"
                      className="flex items-center gap-2.5 px-3.5 py-2.5 text-[0.86rem] font-medium text-stone-600 transition hover:bg-stone-50 hover:text-ink"
                    >
                      <Icon name="list" size={15} className="text-stone-400" />
                      Your reports
                    </Link>
                    <button
                      type="button"
                      onClick={signOut}
                      role="menuitem"
                      className="flex w-full items-center gap-2.5 border-t border-stone-100 px-3.5 py-2.5 text-left text-[0.86rem] font-medium text-status-failed transition hover:bg-status-failed/5"
                    >
                      <Icon name="logout" size={15} />
                      Sign out
                    </button>
                  </div>
                ) : null}
              </div>
            ) : (
              <Link to="/login" className="btn btn-primary btn-sm">
                Sign in
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Phone tab strip — reporting sits under the thumb. */}
      {isAuthenticated ? (
        <nav
          aria-label="Sections"
          className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-stone-200 bg-paper/95 backdrop-blur-md md:hidden"
        >
          <div className="mx-auto flex max-w-md items-stretch justify-between px-2">
            <TabLink to="/home" icon="home" label="Home" />
            <TabLink to="/nearby" icon="map" label="Nearby" />

            <Link
              to="/report"
              className="relative -mt-4 flex w-16 flex-col items-center justify-start"
              aria-label="Report an issue"
            >
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-marigold-400 text-teal-800 shadow-lift transition active:scale-95">
                <Icon name="plus" size={24} strokeWidth={2.4} />
              </span>
              <span className="mt-0.5 text-[0.62rem] font-bold uppercase tracking-wider text-teal-700">
                Report
              </span>
            </Link>

            <TabLink to="/my-complaints" icon="list" label="Reports" />
            <TabLink to="/profile" icon="user" label="You" />
          </div>
        </nav>
      ) : null}
    </>
  );
}

function TabLink({ to, icon, label }) {
  return (
    <NavLink
      to={to}
      className={({ isActive }) =>
        cn(
          'flex w-16 flex-col items-center gap-0.5 py-2.5 text-[0.62rem] font-semibold uppercase tracking-wider transition',
          isActive ? 'text-teal-600' : 'text-stone-400',
        )
      }
    >
      {({ isActive }) => (
        <>
          <Icon name={icon} size={20} strokeWidth={isActive ? 2.2 : 1.7} />
          {label}
        </>
      )}
    </NavLink>
  );
}
