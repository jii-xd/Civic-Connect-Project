import { useCallback, useEffect, useRef, useState } from 'react';

import Icon from './Icon';
import { cn } from '../utils/cn';
import { MAX_AUDIO_MB } from '../utils/constants';
import { formatBytes, formatClock } from '../utils/format';

/** Pick a container the browser can actually record, best quality first. */
const CANDIDATE_TYPES = [
  { mime: 'audio/webm;codecs=opus', ext: 'webm' },
  { mime: 'audio/webm', ext: 'webm' },
  { mime: 'audio/ogg;codecs=opus', ext: 'ogg' },
  { mime: 'audio/mp4', ext: 'm4a' },
];

function pickMimeType() {
  if (typeof MediaRecorder === 'undefined') return null;
  for (const candidate of CANDIDATE_TYPES) {
    if (MediaRecorder.isTypeSupported?.(candidate.mime)) return candidate;
  }
  return { mime: '', ext: 'webm' };
}

const STATE = {
  UNSUPPORTED: 'unsupported',
  IDLE: 'idle',
  REQUESTING: 'requesting',
  RECORDING: 'recording',
  DONE: 'done',
  DENIED: 'denied',
  ERROR: 'error',
};

/**
 * Voice note recorder. Speaking is faster than typing on a phone at the side of
 * a road, and the pipeline's transcription stage turns the recording into the
 * text that gets classified.
 *
 * @param {object} props
 * @param {File|null} props.value
 * @param {(file: File|null) => void} props.onChange
 * @param {number} [props.maxSeconds] hard stop so uploads stay small
 */
export default function VoiceRecorder({
  value,
  onChange,
  maxSeconds = 120,
  maxMb = MAX_AUDIO_MB,
  label = 'Voice note',
  hint = 'Describe the problem out loud. We transcribe it and read it back to you.',
  className = '',
}) {
  const [state, setState] = useState(() => (pickMimeType() ? STATE.IDLE : STATE.UNSUPPORTED));
  const [seconds, setSeconds] = useState(0);
  const [levels, setLevels] = useState(() => new Array(28).fill(0.12));
  const [previewUrl, setPreviewUrl] = useState('');
  const [problem, setProblem] = useState('');

  const recorder = useRef(null);
  const stream = useRef(null);
  const chunks = useRef([]);
  const ticker = useRef(null);
  const audioContext = useRef(null);
  const analyser = useRef(null);
  const raf = useRef(null);

  /* --------------------------------------------------------------- preview */
  useEffect(() => {
    if (!value) {
      setPreviewUrl('');
      return undefined;
    }
    const url = URL.createObjectURL(value);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [value]);

  const teardown = useCallback(() => {
    clearInterval(ticker.current);
    ticker.current = null;
    if (raf.current) cancelAnimationFrame(raf.current);
    raf.current = null;
    analyser.current = null;
    if (audioContext.current && audioContext.current.state !== 'closed') {
      audioContext.current.close().catch(() => {});
    }
    audioContext.current = null;
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
    if (recorder.current && recorder.current.state !== 'inactive') {
      try {
        recorder.current.stop();
      } catch {
        /* already stopping */
      }
    }
    recorder.current = null;
  }, []);

  // Release the microphone whatever happens to the page.
  useEffect(() => teardown, [teardown]);

  function meter() {
    if (!analyser.current) return;
    const buffer = new Uint8Array(analyser.current.frequencyBinCount);
    analyser.current.getByteTimeDomainData(buffer);
    let peak = 0;
    for (let i = 0; i < buffer.length; i += 1) {
      peak = Math.max(peak, Math.abs(buffer[i] - 128) / 128);
    }
    setLevels((current) => [...current.slice(1), Math.max(0.12, Math.min(1, peak * 2.4))]);
    raf.current = requestAnimationFrame(meter);
  }

  async function start() {
    const picked = pickMimeType();
    if (!picked) {
      setState(STATE.UNSUPPORTED);
      return;
    }

    setProblem('');
    setState(STATE.REQUESTING);

    try {
      const media = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      });
      stream.current = media;

      // Live level meter, so it is obvious the microphone is actually hearing.
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        audioContext.current = new AudioCtx();
        const source = audioContext.current.createMediaStreamSource(media);
        analyser.current = audioContext.current.createAnalyser();
        analyser.current.fftSize = 512;
        source.connect(analyser.current);
        raf.current = requestAnimationFrame(meter);
      }

      chunks.current = [];
      const instance = new MediaRecorder(media, picked.mime ? { mimeType: picked.mime } : undefined);
      recorder.current = instance;

      instance.ondataavailable = (event) => {
        if (event.data?.size > 0) chunks.current.push(event.data);
      };

      instance.onstop = () => {
        const type = instance.mimeType || picked.mime || 'audio/webm';
        const blob = new Blob(chunks.current, { type });
        chunks.current = [];
        teardown();

        if (blob.size === 0) {
          setProblem('Nothing was recorded. Check your microphone and try again.');
          setState(STATE.IDLE);
          return;
        }
        if (blob.size > maxMb * 1024 * 1024) {
          setProblem(`That recording is ${formatBytes(blob.size)}. The limit is ${maxMb} MB.`);
          setState(STATE.IDLE);
          return;
        }

        const file = new File([blob], `voice-note.${picked.ext}`, { type });
        onChange?.(file);
        setState(STATE.DONE);
      };

      instance.start(250);
      setSeconds(0);
      setState(STATE.RECORDING);

      ticker.current = setInterval(() => {
        setSeconds((current) => {
          const next = current + 1;
          if (next >= maxSeconds) stop();
          return next;
        });
      }, 1000);
    } catch (error) {
      teardown();
      if (error?.name === 'NotAllowedError' || error?.name === 'SecurityError') {
        setState(STATE.DENIED);
      } else {
        setProblem('This device would not start recording. Type the description instead.');
        setState(STATE.ERROR);
      }
    }
  }

  function stop() {
    if (recorder.current && recorder.current.state === 'recording') {
      recorder.current.stop();
    } else {
      teardown();
      setState(value ? STATE.DONE : STATE.IDLE);
    }
  }

  function reset() {
    onChange?.(null);
    setSeconds(0);
    setProblem('');
    setLevels(new Array(28).fill(0.12));
    setState(STATE.IDLE);
  }

  const remaining = Math.max(0, maxSeconds - seconds);

  return (
    <div className={className}>
      <div className="mb-1.5 flex items-baseline justify-between gap-3">
        <span className="label mb-0">{label}</span>
        <span className="text-micro text-stone-400">Optional</span>
      </div>

      <div className="card-hair overflow-hidden">
        {state === STATE.UNSUPPORTED ? (
          <p className="px-4 py-5 text-sm text-stone-500">
            This browser cannot record audio. Type the description instead — it works just as well.
          </p>
        ) : state === STATE.RECORDING || state === STATE.REQUESTING ? (
          <div className="px-4 py-4">
            <div className="flex items-center gap-3">
              <span className="relative flex h-2.5 w-2.5 shrink-0" aria-hidden="true">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-status-failed opacity-70" />
                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-status-failed" />
              </span>
              <span className="data text-sm font-semibold text-ink" aria-live="off">
                {formatClock(seconds)}
              </span>
              <span className="text-micro text-stone-400">
                {state === STATE.REQUESTING ? 'Waiting for the microphone' : `${remaining}s left`}
              </span>
              <button type="button" onClick={stop} className="btn btn-danger btn-sm ml-auto">
                <Icon name="stop" size={13} />
                Stop
              </button>
            </div>

            {/* Live input level — proof the microphone is picking you up. */}
            <div className="mt-3 flex h-10 items-end gap-[3px]" aria-hidden="true">
              {levels.map((level, index) => (
                <span
                  key={index}
                  className="flex-1 rounded-full bg-teal-400/80"
                  style={{ height: `${Math.round(level * 100)}%` }}
                />
              ))}
            </div>
          </div>
        ) : state === STATE.DONE && value && previewUrl ? (
          <div className="px-4 py-4">
            <audio src={previewUrl} controls preload="metadata" className="w-full">
              <track kind="captions" />
            </audio>
            <div className="mt-3 flex items-center justify-between gap-3">
              <p className="data text-stone-400">
                {value.name} · {formatBytes(value.size)}
              </p>
              <div className="flex gap-1.5">
                <button type="button" onClick={start} className="btn btn-outline btn-sm">
                  <Icon name="mic" size={13} />
                  Record again
                </button>
                <button
                  type="button"
                  onClick={reset}
                  className="btn btn-ghost btn-sm text-status-failed hover:bg-status-failed/10"
                >
                  <Icon name="trash" size={13} />
                  <span className="sr-only sm:not-sr-only">Remove</span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-3.5 px-4 py-4">
            <button type="button" onClick={start} className="btn btn-primary">
              <Icon name="mic" size={16} />
              Record a voice note
            </button>
            <p className="text-micro leading-snug text-stone-500">
              Up to {Math.round(maxSeconds / 60)} min. Speaking is quicker than typing.
            </p>
          </div>
        )}
      </div>

      <p
        className={cn(
          'hint',
          (problem || state === STATE.DENIED) && 'font-semibold text-status-failed',
        )}
        aria-live="polite"
      >
        {state === STATE.DENIED
          ? 'Microphone permission is off. Turn it on in your browser settings, or type the description.'
          : problem || hint}
      </p>
    </div>
  );
}
