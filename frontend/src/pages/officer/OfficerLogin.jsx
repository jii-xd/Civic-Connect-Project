import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';

import Icon from '../../components/Icon';
import TextField from '../../components/TextField';
import AuthShell from '../../components/layout/AuthShell';
import { homePathForRole, useAuth } from '../../contexts/AuthContext';
import { ROLES } from '../../utils/constants';

const POINTS = [
  {
    icon: 'route',
    title: 'Pre-sorted queue',
    body: 'Only your department’s reports, already classified by category, severity and urgency.',
  },
  {
    icon: 'copy',
    title: 'Duplicates collapsed',
    body: 'Repeat reports of one problem arrive merged, with the support count that proves its scale.',
  },
  {
    icon: 'map',
    title: 'Field map',
    body: 'See the whole ward at once and plan a round instead of chasing one pin at a time.',
  },
];

export default function OfficerLogin() {
  const { login, logout, isAuthenticated, isStaff, role, loading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const [failure, setFailure] = useState(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ defaultValues: { email: '', password: '' } });

  const redirectTo = location.state?.from || params.get('next') || null;

  if (!loading && isAuthenticated && isStaff) {
    return <Navigate to={redirectTo || homePathForRole(role)} replace />;
  }

  async function onSubmit(values) {
    setFailure(null);
    try {
      const user = await login({ email: values.email.trim(), password: values.password });
      if (user?.role !== ROLES.OFFICER && user?.role !== ROLES.ADMIN) {
        // Correct credentials, wrong desk. Drop the session so the staff screen
        // never holds a citizen token.
        logout();
        setFailure(
          'That account is registered as a resident, not department staff. Use the resident sign-in.',
        );
        return;
      }
      navigate(redirectTo || homePathForRole(user.role), { replace: true });
    } catch (error) {
      setFailure(error?.message || 'We could not sign you in. Try again.');
    }
  }

  return (
    <AuthShell
      tone="staff"
      eyebrow="Staff sign-in"
      title="Department workspace"
      subtitle="For officers and administrators of Chennai's civic departments."
      points={POINTS}
      footer={
        <p className="text-micro text-stone-400">
          Reporting an issue as a resident?{' '}
          <Link to="/login" className="font-semibold text-stone-500 underline underline-offset-2">
            Resident sign-in
          </Link>
        </p>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <div className="flex items-start gap-2.5 rounded-xl bg-teal-50 px-3.5 py-3 text-[0.82rem] leading-relaxed text-teal-700">
          <Icon name="shield" size={16} className="mt-0.5 shrink-0 text-teal-500" />
          <span>
            Staff accounts are created by an administrator and tied to one department. There is no
            self-registration here.
          </span>
        </div>

        {failure ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl bg-status-failed/10 px-3.5 py-3 text-[0.85rem] font-medium text-status-failed"
          >
            <Icon name="alert-triangle" size={16} className="mt-0.5 shrink-0" />
            <span>{failure}</span>
          </div>
        ) : null}

        <TextField
          label="Work email"
          type="email"
          icon="mail"
          placeholder="officer@department.gov.in"
          autoComplete="email"
          error={errors.email?.message}
          {...register('email', {
            required: 'Enter your work email.',
            pattern: {
              value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
              message: 'That does not look like an email address.',
            },
          })}
        />

        <TextField
          label="Password"
          type="password"
          placeholder="Your password"
          autoComplete="current-password"
          error={errors.password?.message}
          {...register('password', { required: 'Enter your password.' })}
        />

        <button type="submit" disabled={isSubmitting} className="btn btn-primary btn-lg w-full">
          {isSubmitting ? (
            <>
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
              Signing in
            </>
          ) : (
            <>
              Enter workspace
              <Icon name="arrow-right" size={16} />
            </>
          )}
        </button>
      </form>
    </AuthShell>
  );
}
