import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';

import Icon from '../components/Icon';
import TextField from '../components/TextField';
import AuthShell from '../components/layout/AuthShell';
import { homePathForRole, useAuth } from '../contexts/AuthContext';

const POINTS = [
  {
    icon: 'sparkles',
    title: 'It sorts itself out',
    body: 'Your photo and words are read, categorised and sent to the right department automatically.',
  },
  {
    icon: 'copy',
    title: 'No duplicate reports',
    body: 'If a neighbour already filed the same issue, you can add your support instead of starting again.',
  },
  {
    icon: 'bell',
    title: 'You hear back',
    body: 'Acknowledged, in progress, resolved — every change lands on your screen as it happens.',
  },
];

export default function Login() {
  const { login, isAuthenticated, role, loading } = useAuth();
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

  if (!loading && isAuthenticated) {
    return <Navigate to={redirectTo || homePathForRole(role)} replace />;
  }

  async function onSubmit(values) {
    setFailure(null);
    try {
      const user = await login({ email: values.email.trim(), password: values.password });
      navigate(redirectTo || homePathForRole(user?.role), { replace: true });
    } catch (error) {
      setFailure(error?.message || 'We could not sign you in. Try again.');
    }
  }

  return (
    <AuthShell
      eyebrow="Welcome back"
      title="Sign in to CivicConnect"
      subtitle="Report a civic issue in Chennai and follow exactly what happens to it."
      points={POINTS}
      footer={
        <>
          <p>
            New here?{' '}
            <Link to="/register" className="font-semibold text-teal-600 underline decoration-teal-200 underline-offset-2 hover:decoration-teal-500">
              Create an account
            </Link>
          </p>
          <p className="mt-3 text-micro text-stone-400">
            Department staff?{' '}
            <Link to="/officer/login" className="font-semibold text-stone-500 underline underline-offset-2">
              Use the staff sign-in
            </Link>
          </p>
        </>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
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
          label="Email address"
          type="email"
          icon="mail"
          placeholder="you@example.com"
          autoComplete="email"
          enterKeyHint="next"
          error={errors.email?.message}
          {...register('email', {
            required: 'Enter the email you registered with.',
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
          enterKeyHint="go"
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
              Sign in
              <Icon name="arrow-right" size={16} />
            </>
          )}
        </button>
      </form>
    </AuthShell>
  );
}
