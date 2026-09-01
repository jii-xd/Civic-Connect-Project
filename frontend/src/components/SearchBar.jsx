import { useEffect, useRef, useState } from 'react';

import Icon from './Icon';
import { cn } from '../utils/cn';

/**
 * Search input for the hybrid BM25 + semantic endpoint. Typing is debounced so a
 * rerank does not run on every keystroke; Enter searches immediately.
 */
export default function SearchBar({
  value = '',
  onChange,
  onSubmit,
  placeholder = 'Search reports — "waterlogging in T. Nagar"',
  debounceMs = 420,
  loading = false,
  autoFocus = false,
  label = 'Search reports',
  hint,
  className = '',
}) {
  const [text, setText] = useState(value);
  const timer = useRef(null);
  const inputRef = useRef(null);
  const onChangeRef = useRef(onChange);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    setText(value);
  }, [value]);

  useEffect(() => () => clearTimeout(timer.current), []);

  function update(next) {
    setText(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => onChangeRef.current?.(next.trim()), debounceMs);
  }

  function submit(event) {
    event.preventDefault();
    clearTimeout(timer.current);
    const query = text.trim();
    onChangeRef.current?.(query);
    onSubmit?.(query);
  }

  function clear() {
    clearTimeout(timer.current);
    setText('');
    onChangeRef.current?.('');
    inputRef.current?.focus();
  }

  return (
    <form role="search" onSubmit={submit} className={className}>
      <label htmlFor="cc-search" className="sr-only">
        {label}
      </label>
      <div className="relative">
        <span
          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-400"
          aria-hidden="true"
        >
          {loading ? (
            <span className="block h-4 w-4 animate-spin rounded-full border-2 border-teal-200 border-t-teal-500" />
          ) : (
            <Icon name="search" size={17} />
          )}
        </span>
        <input
          id="cc-search"
          ref={inputRef}
          type="search"
          value={text}
          autoFocus={autoFocus}
          onChange={(event) => update(event.target.value)}
          placeholder={placeholder}
          enterKeyHint="search"
          autoComplete="off"
          className={cn('field pl-11', text ? 'pr-11' : 'pr-3.5')}
          aria-describedby={hint ? 'cc-search-hint' : undefined}
        />
        {text ? (
          <button
            type="button"
            onClick={clear}
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-2 text-stone-400 transition hover:bg-stone-100 hover:text-ink"
            aria-label="Clear search"
          >
            <Icon name="x" size={15} />
          </button>
        ) : null}
      </div>
      {hint ? (
        <p id="cc-search-hint" className="hint">
          {hint}
        </p>
      ) : null}
    </form>
  );
}
