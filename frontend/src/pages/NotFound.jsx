import { Link, useLocation } from 'react-router-dom';

import Icon from '../components/Icon';
import Logo from '../components/Logo';
import { useAuth } from '../contexts/AuthContext';

export default function NotFound() {
  const location = useLocation();
  const { isAuthenticated, homePath } = useAuth();

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-surface px-6 py-16 text-center">
      <div className="kolam pointer-events-none absolute inset-x-0 top-0 h-56 opacity-60" aria-hidden="true" />

      <Logo size={40} className="relative" />

      <p className="eyebrow mt-10">Error 404</p>
      <h1 className="mt-3 max-w-lg font-display text-display-sm font-semibold leading-tight tracking-tight text-ink">
        There is nothing at this address
      </h1>
      <p className="mt-3 max-w-md text-[0.95rem] leading-relaxed text-stone-500">
        The page{' '}
        <code className="data rounded-md bg-stone-100 px-1.5 py-0.5 text-stone-600">
          {location.pathname}
        </code>{' '}
        does not exist. It may have been a link to a report that was merged into another one.
      </p>

      <div className="mt-8 flex flex-wrap items-center justify-center gap-2.5">
        <Link to={isAuthenticated ? homePath : '/login'} className="btn btn-primary">
          <Icon name="home" size={16} />
          {isAuthenticated ? 'Back to your home' : 'Sign in'}
        </Link>
        {isAuthenticated ? (
          <Link to="/nearby" className="btn btn-outline">
            <Icon name="map" size={16} />
            Browse nearby issues
          </Link>
        ) : null}
      </div>
    </div>
  );
}
