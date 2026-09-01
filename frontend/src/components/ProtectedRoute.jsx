import { Navigate, Outlet, useLocation } from 'react-router-dom';

import Logo from './Logo';
import { homePathForRole, useAuth } from '../contexts/AuthContext';
import { ROLES } from '../utils/constants';

function BootScreen() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-surface px-6">
      <div className="text-center">
        <Logo size={44} className="justify-center" />
        <div className="mx-auto mt-6 h-0.5 w-32 overflow-hidden rounded-full bg-teal-100">
          <span className="block h-full w-1/3 animate-rail-flow bg-teal-500" />
        </div>
        <p className="mt-4 text-micro text-stone-500">Restoring your session</p>
      </div>
    </div>
  );
}

/**
 * Role-gated route wrapper.
 *
 * @param {object} props
 * @param {string[]} [props.roles]  roles allowed through; omit to allow any signed-in user
 * @param {React.ReactNode} [props.children] rendered instead of <Outlet/> when given
 */
export default function ProtectedRoute({ roles, children }) {
  const { isAuthenticated, loading, role } = useAuth();
  const location = useLocation();

  if (loading) return <BootScreen />;

  const staffOnly =
    Array.isArray(roles) && roles.length > 0 && !roles.includes(ROLES.CITIZEN);

  if (!isAuthenticated) {
    return (
      <Navigate
        to={staffOnly ? '/officer/login' : '/login'}
        replace
        state={{ from: location.pathname + location.search }}
      />
    );
  }

  if (Array.isArray(roles) && roles.length > 0 && !roles.includes(role)) {
    // Signed in, wrong desk. Send them to their own home rather than a dead end.
    return <Navigate to={homePathForRole(role)} replace />;
  }

  return children ?? <Outlet />;
}

export { BootScreen };
