import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, Navigate, useNavigate } from 'react-router-dom';

import Icon from '../components/Icon';
import TextField from '../components/TextField';
import AuthShell from '../components/layout/AuthShell';
import { cn } from '../utils/cn';
import { homePathForRole, useAuth } from '../contexts/AuthContext';

const POINTS = [
  {
    icon: 'camera',
    title: 'One photo is enough',
    body: 'Add a picture, drop the pin, and speak or type what is wrong. That is the whole report.',
  },
  {
    icon: 'route',
    title: 'Routed, not lost',
    body: 'Reports go to the department that actually owns the fix — Metro Water, TANGEDCO, GCC and 13 more.',
  },
  {
    icon: 'support',
    title: 'Weight of numbers',
    body: 'Supporting an existing report tells the department how many people the problem affects.',
  },
];

/** Rough, honest strength read-out — no dictionary, just length and variety. */
function strengthOf(password = '') {
  if (!password) return { score: 0, label: '', tone: '' };
  let score = 0;
  if (password.length >= 8) score += 1;
  if (password.length >= 12) score += 1;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1;
  if (/\d/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password)) score += 1;
  const capped = Math.min(score, 4);
  return {
    score: capped,
    label: ['Too short', 'Weak', 'Fair', 'Good', 'Strong'][capped],
    tone: ['bg-status-failed', 'bg-status-failed', 'bg-marigold-400', 'bg-teal-400', 'bg-status-resolved'][
      capped
    ],
  };
}

export default function Register() {
  const { register: createAccount, isAuthenticated, role, loading } = useAuth();
  const navigate = useNavigate();
  const [failure, setFailure] = useState(null);

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm({
    defaultValues: { name: '', email: '', phone: '', password: '', confirm: '' },
    mode: 'onBlur',
  });

  const password = watch('password');
  const strength = strengthOf(password);

  if (!loading && isAuthenticated) return <Navigate to={homePathForRole(role)} replace />;

  async function onSubmit(values) {
    setFailure(null);
    try {
      const user = await createAccount({
        name: values.name.trim(),
        email: values.email.trim(),
        password: values.password,
        phone: values.phone.trim() || undefined,
      });
      navigate(homePathForRole(user?.role), { replace: true });
    } catch (error) {
      setFailure(error?.message || 'We could not create your account. Try again.');
    }
  }

  return (
    <AuthShell
      eyebrow="Create an account"
      title="Start reporting in a minute"
      subtitle="Your name is shown on reports you file so departments can follow up. Your email and phone stay private."
      points={POINTS}
      footer={
        <p>
          Already registered?{' '}
          <Link
            to="/login"
            className="font-semibold text-teal-600 underline decoration-teal-200 underline-offset-2 hover:decoration-teal-500"
          >
            Sign in instead
          </Link>
        </p>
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
          label="Full name"
          icon="user"
          placeholder="Your name"
          autoComplete="name"
          error={errors.name?.message}
          {...register('name', {
            required: 'Tell us your name.',
            minLength: { value: 2, message: 'That is too short to be a name.' },
            maxLength: { value: 80, message: 'Keep it under 80 characters.' },
          })}
        />

        <TextField
          label="Email address"
          type="email"
          icon="mail"
          placeholder="you@example.com"
          autoComplete="email"
          error={errors.email?.message}
          {...register('email', {
            required: 'We need an email to reach you.',
            pattern: {
              value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
              message: 'That does not look like an email address.',
            },
          })}
        />

        <TextField
          label="Phone number"
          type="tel"
          icon="phone"
          placeholder="98765 43210"
          autoComplete="tel"
          optional
          hint="Departments occasionally call to confirm a location."
          error={errors.phone?.message}
          {...register('phone', {
            pattern: {
              value: /^[+\d][\d\s-]{7,15}$/,
              message: 'Use digits only, with an optional +country code.',
            },
          })}
        />

        <div>
          <TextField
            label="Password"
            type="password"
            placeholder="At least 8 characters"
            autoComplete="new-password"
            error={errors.password?.message}
            {...register('password', {
              required: 'Choose a password.',
              minLength: { value: 8, message: 'Use at least 8 characters.' },
            })}
          />
          {password ? (
            <div className="mt-2 flex items-center gap-2.5">
              <div className="flex flex-1 gap-1" aria-hidden="true">
                {[0, 1, 2, 3].map((index) => (
                  <span
                    key={index}
                    className={cn(
                      'h-1 flex-1 rounded-full transition-colors duration-300',
                      index < strength.score ? strength.tone : 'bg-stone-200',
                    )}
                  />
                ))}
              </div>
              <span className="data w-16 shrink-0 text-right text-stone-500" aria-live="polite">
                {strength.label}
              </span>
            </div>
          ) : null}
        </div>

        <TextField
          label="Confirm password"
          type="password"
          placeholder="Type it once more"
          autoComplete="new-password"
          error={errors.confirm?.message}
          {...register('confirm', {
            required: 'Confirm your password.',
            validate: (value) => value === password || 'The two passwords do not match.',
          })}
        />

        <button type="submit" disabled={isSubmitting} className="btn btn-primary btn-lg w-full">
          {isSubmitting ? (
            <>
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
              Creating your account
            </>
          ) : (
            <>
              Create account
              <Icon name="arrow-right" size={16} />
            </>
          )}
        </button>

        <p className="text-center text-micro leading-relaxed text-stone-400">
          By creating an account you agree that reports you file — the photo, description and
          location — are visible to other residents and to city staff.
        </p>
      </form>
    </AuthShell>
  );
}
