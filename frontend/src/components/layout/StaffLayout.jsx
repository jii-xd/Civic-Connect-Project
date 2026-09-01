import { useState } from 'react';
import { Outlet } from 'react-router-dom';

import Icon from '../Icon';
import Logo from '../Logo';
import NotificationPanel from '../NotificationPanel';
import Sidebar from '../Sidebar';
import { useAuth } from '../../contexts/AuthContext';
import { departmentShortLabel } from '../../utils/format';

/**
 * Chrome for officers and admins: a permanent rail on desktop, a drawer on a
 * phone, and a denser content column than the citizen side.
 */
export default function StaffLayout() {
  const { user, department, isAdmin } = useAuth();
  const [drawerOpen, setDrawerOpen] = useState(false);

  return (
    <div className="min-h-screen bg-surface">
      <a
        href="#cc-main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-teal-500 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Skip to content
      </a>

      <Sidebar open={drawerOpen} onClose={() => setDrawerOpen(false)} />

      <div className="lg:pl-64">
        {/* phone header — the sidebar is a drawer at this width */}
        <header className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b border-stone-200 bg-paper/90 px-3 backdrop-blur-md lg:hidden">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="Open navigation"
            className="rounded-xl p-2 text-stone-600 transition hover:bg-stone-100"
          >
            <Icon name="menu" size={20} />
          </button>
          <Logo showWordmark={false} size={28} />
          <span className="truncate text-[0.86rem] font-semibold text-ink">
            {isAdmin ? 'Administration' : department ? departmentShortLabel(department) : 'Officer'}
          </span>
          <div className="ml-auto">
            <NotificationPanel detailBase="/officer/complaints" />
          </div>
        </header>

        {/* desktop context strip */}
        <header className="sticky top-0 z-20 hidden h-16 items-center gap-4 border-b border-stone-200 bg-paper/85 px-6 backdrop-blur-md lg:flex">
          <div className="min-w-0">
            <p className="eyebrow text-stone-400">
              {isAdmin ? 'City-wide administration' : 'Department workspace'}
            </p>
            <p className="truncate text-[0.95rem] font-semibold text-ink">
              {isAdmin
                ? 'Greater Chennai Corporation'
                : department
                  ? departmentShortLabel(department)
                  : 'Unassigned department'}
            </p>
          </div>
          <div className="ml-auto flex items-center gap-3">
            <p className="hidden text-right text-micro text-stone-500 xl:block">
              Signed in as
              <span className="ml-1 font-semibold text-ink">{user?.name}</span>
            </p>
            <NotificationPanel detailBase="/officer/complaints" />
          </div>
        </header>

        <main id="cc-main" className="px-3 py-4 sm:px-5 sm:py-6 lg:px-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
