import { forwardRef, useId, useState } from 'react';

import Icon from './Icon';
import { cn } from '../utils/cn';

/**
 * Labelled text input. Every input in the product goes through here so the
 * label, hint, error text and `aria-describedby` wiring can never drift apart.
 * Password fields get a reveal toggle, because typing a password on a phone
 * without one is how people get locked out.
 *
 * Works with React Hook Form: spread `{...register('email', rules)}` onto it.
 */
const TextField = forwardRef(function TextField(
  {
    label,
    type = 'text',
    error,
    hint,
    icon,
    suffix,
    optional = false,
    className = '',
    inputClassName = '',
    id,
    ...inputProps
  },
  ref,
) {
  const uid = useId();
  const fieldId = id || `f-${uid}`;
  const hintId = `${fieldId}-hint`;
  const errorId = `${fieldId}-error`;
  const [revealed, setRevealed] = useState(false);

  const isPassword = type === 'password';
  const resolvedType = isPassword && revealed ? 'text' : type;

  return (
    <div className={className}>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={fieldId} className="label">
          {label}
        </label>
        {optional ? <span className="text-micro text-stone-400">Optional</span> : null}
      </div>

      <div className="relative">
        {icon ? (
          <span
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-400"
            aria-hidden="true"
          >
            <Icon name={icon} size={16} />
          </span>
        ) : null}

        <input
          {...inputProps}
          ref={ref}
          id={fieldId}
          type={resolvedType}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={cn(hint && hintId, error && errorId) || undefined}
          className={cn(
            'field',
            icon && 'pl-10',
            (isPassword || suffix) && 'pr-11',
            error && 'field-error',
            inputClassName,
          )}
        />

        {isPassword ? (
          <button
            type="button"
            onClick={() => setRevealed((current) => !current)}
            className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-full p-2 text-stone-400 transition hover:bg-stone-100 hover:text-ink"
            aria-label={revealed ? 'Hide password' : 'Show password'}
          >
            <Icon name={revealed ? 'eye' : 'lock'} size={15} />
          </button>
        ) : suffix ? (
          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-micro text-stone-400">
            {suffix}
          </span>
        ) : null}
      </div>

      {error ? (
        <p id={errorId} className="error-text" role="alert">
          <Icon name="alert" size={12} />
          {error}
        </p>
      ) : hint ? (
        <p id={hintId} className="hint">
          {hint}
        </p>
      ) : null}
    </div>
  );
});

export default TextField;
