import { useId, useState } from 'react';

import Icon from './Icon';
import { cn } from '../utils/cn';
import {
  CATEGORY_LIST,
  DAYS_OPTIONS,
  PUBLIC_STATUS_LIST,
  RADIUS_OPTIONS,
  SEVERITY_LIST,
} from '../utils/constants';
import { categoryLabel, severityLabel, statusLabel } from '../utils/format';

const FIELD_ORDER = ['category', 'status', 'severity', 'days', 'radius'];

/**
 * Filters for the nearby feed and the officer queue.
 *
 * @param {object} props
 * @param {object} props.value   { category, status, severity, days, radius }
 * @param {(next:object)=>void} props.onChange
 * @param {string[]} [props.fields] which controls to show, in order
 */
export default function FilterPanel({
  value = {},
  onChange,
  fields = FIELD_ORDER,
  collapsible = true,
  className = '',
}) {
  const uid = useId();
  const [open, setOpen] = useState(false);

  const shown = FIELD_ORDER.filter((field) => fields.includes(field));
  const activeCount = shown.filter((field) => {
    const current = value[field];
    if (field === 'radius') return current && Number(current) !== 2000;
    if (field === 'days') return current && Number(current) !== 30;
    return Boolean(current);
  }).length;

  function set(field, next) {
    onChange?.({ ...value, [field]: next === '' ? undefined : next });
  }

  function clearAll() {
    const cleared = {};
    for (const field of shown) cleared[field] = undefined;
    onChange?.({ ...value, ...cleared });
  }

  const controls = {
    category: (
      <Select
        id={`${uid}-category`}
        label="Category"
        value={value.category || ''}
        onChange={(next) => set('category', next)}
        options={[
          { value: '', label: 'All categories' },
          ...CATEGORY_LIST.map((code) => ({ value: code, label: categoryLabel(code) })),
        ]}
      />
    ),
    status: (
      <Select
        id={`${uid}-status`}
        label="Status"
        value={value.status || ''}
        onChange={(next) => set('status', next)}
        options={[
          { value: '', label: 'Any status' },
          ...PUBLIC_STATUS_LIST.map((code) => ({ value: code, label: statusLabel(code) })),
        ]}
      />
    ),
    severity: (
      <Select
        id={`${uid}-severity`}
        label="Severity"
        value={value.severity || ''}
        onChange={(next) => set('severity', next)}
        options={[
          { value: '', label: 'Any severity' },
          ...SEVERITY_LIST.map((code) => ({ value: code, label: severityLabel(code) })),
        ]}
      />
    ),
    days: (
      <Select
        id={`${uid}-days`}
        label="Reported"
        value={String(value.days ?? '')}
        onChange={(next) => set('days', next ? Number(next) : undefined)}
        options={[
          { value: '', label: 'Any time' },
          ...DAYS_OPTIONS.map((option) => ({ value: String(option.value), label: option.label })),
        ]}
      />
    ),
    radius: (
      <Select
        id={`${uid}-radius`}
        label="Within"
        value={String(value.radius ?? '')}
        onChange={(next) => set('radius', next ? Number(next) : undefined)}
        options={RADIUS_OPTIONS.map((option) => ({
          value: String(option.value),
          label: option.label,
        }))}
      />
    ),
  };

  return (
    <div className={cn('card-hair overflow-hidden', className)}>
      <div className="flex items-center justify-between gap-3 px-4 py-3">
        <div className="flex items-center gap-2">
          <Icon name="filter" size={15} className="text-teal-500" />
          <span className="text-sm font-semibold text-ink">Filters</span>
          {activeCount > 0 ? (
            <span className="rounded-full bg-teal-500 px-1.5 py-0.5 text-[0.62rem] font-bold text-white">
              {activeCount}
            </span>
          ) : null}
        </div>

        <div className="flex items-center gap-1">
          {activeCount > 0 ? (
            <button
              type="button"
              onClick={clearAll}
              className="rounded-full px-2.5 py-1 text-micro font-semibold text-stone-500 transition hover:bg-stone-100 hover:text-ink"
            >
              Clear
            </button>
          ) : null}
          {collapsible ? (
            <button
              type="button"
              onClick={() => setOpen((current) => !current)}
              aria-expanded={open}
              aria-controls={`${uid}-panel`}
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-micro font-semibold text-teal-600 transition hover:bg-teal-50 sm:hidden"
            >
              {open ? 'Hide' : 'Show'}
              <Icon name={open ? 'chevron-up' : 'chevron-down'} size={13} />
            </button>
          ) : null}
        </div>
      </div>

      <div
        id={`${uid}-panel`}
        className={cn(
          'grid gap-3 border-t border-stone-200 px-4 py-3.5 sm:grid-cols-2 lg:grid-cols-3',
          collapsible && !open && 'hidden sm:grid',
        )}
      >
        {shown.map((field) => (
          <div key={field}>{controls[field]}</div>
        ))}
      </div>
    </div>
  );
}

function Select({ id, label, value, onChange, options }) {
  return (
    <>
      <label htmlFor={id} className="mb-1 block text-[0.68rem] font-semibold uppercase tracking-wide text-stone-500">
        {label}
      </label>
      <select id={id} value={value} onChange={(event) => onChange(event.target.value)} className="select">
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </>
  );
}
