import { useEffect, useRef, useState } from 'react';

import Icon from './Icon';
import { cn } from '../utils/cn';
import { ACCEPTED_IMAGE_ACCEPT, ACCEPTED_IMAGE_TYPES, MAX_IMAGE_MB } from '../utils/constants';
import { formatBytes } from '../utils/format';

/**
 * Photo attachment with a live preview. Type and size are checked in the browser
 * against the same limits the API enforces (MAX_IMAGE_MB), so a person is told
 * before a slow mobile upload starts rather than after.
 *
 * @param {object} props
 * @param {File|null} props.value
 * @param {(file: File|null) => void} props.onChange
 */
export default function ImageUploader({
  value,
  onChange,
  maxMb = MAX_IMAGE_MB,
  label = 'Photo of the issue',
  hint = 'A clear photo helps the department find and fix it faster.',
  optional = true,
  id = 'cc-image',
  className = '',
}) {
  const [preview, setPreview] = useState('');
  const [problem, setProblem] = useState('');
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef(null);

  useEffect(() => {
    if (!value) {
      setPreview('');
      return undefined;
    }
    const url = URL.createObjectURL(value);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [value]);

  function accept(file) {
    if (!file) return;
    if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) {
      setProblem('That file type will not upload. Use a JPG, PNG or WebP image.');
      return;
    }
    if (file.size > maxMb * 1024 * 1024) {
      setProblem(`That photo is ${formatBytes(file.size)}. The limit is ${maxMb} MB.`);
      return;
    }
    setProblem('');
    onChange?.(file);
  }

  function clear() {
    setProblem('');
    onChange?.(null);
    if (inputRef.current) inputRef.current.value = '';
  }

  return (
    <div className={className}>
      <div className="mb-1.5 flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="label mb-0">
          {label}
        </label>
        {optional ? <span className="text-micro text-stone-400">Optional</span> : null}
      </div>

      {value && preview ? (
        <div className="relative overflow-hidden rounded-2xl bg-stone-100 shadow-hair">
          <img src={preview} alt="Photo you attached" className="max-h-72 w-full object-cover" />
          <div className="flex items-center justify-between gap-3 bg-paper px-3.5 py-2.5">
            <div className="min-w-0">
              <p className="truncate text-micro font-semibold text-ink">{value.name}</p>
              <p className="data text-stone-400">{formatBytes(value.size)}</p>
            </div>
            <div className="flex shrink-0 gap-1.5">
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="btn btn-outline btn-sm"
              >
                <Icon name="refresh" size={13} />
                Replace
              </button>
              <button
                type="button"
                onClick={clear}
                className="btn btn-ghost btn-sm text-status-failed hover:bg-status-failed/10"
              >
                <Icon name="trash" size={13} />
                <span className="sr-only sm:not-sr-only">Remove</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            accept(event.dataTransfer.files?.[0]);
          }}
          className={cn(
            'rounded-2xl border-2 border-dashed bg-paper/60 px-4 py-7 text-center transition',
            dragging ? 'border-teal-400 bg-teal-50' : 'border-stone-300',
            problem && 'border-status-failed',
          )}
        >
          <span className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-teal-50 text-teal-500">
            <Icon name="camera" size={21} />
          </span>
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="btn btn-primary btn-sm"
          >
            <Icon name="upload" size={14} />
            Add a photo
          </button>
          <p className="mt-2.5 text-micro text-stone-500">
            Or drop a file here · JPG, PNG or WebP up to {maxMb} MB
          </p>
        </div>
      )}

      <input
        ref={inputRef}
        id={id}
        type="file"
        accept={ACCEPTED_IMAGE_ACCEPT}
        capture="environment"
        className="sr-only"
        onChange={(event) => accept(event.target.files?.[0])}
        aria-describedby={`${id}-hint`}
      />

      <p id={`${id}-hint`} className={cn('hint', problem && 'text-status-failed font-semibold')}>
        {problem || hint}
      </p>
    </div>
  );
}
