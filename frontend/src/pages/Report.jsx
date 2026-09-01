import { useCallback, useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';

import Icon from '../components/Icon';
import ImageUploader from '../components/ImageUploader';
import LocationPicker from '../components/LocationPicker';
import ProcessingTimeline from '../components/ProcessingTimeline';
import StatusBadge from '../components/StatusBadge';
import TextField from '../components/TextField';
import VoiceRecorder from '../components/VoiceRecorder';
import { newIdempotencyKey } from '../api/client';
import { checkDuplicate, createComplaint } from '../api/complaints';
import { useToast } from '../contexts/ToastContext';
import useGeolocation from '../hooks/useGeolocation';
import { cn } from '../utils/cn';
import { PIPELINE_STAGES } from '../utils/constants';
import {
  categoryOf,
  complaintId as idOf,
  distanceOf,
  imageUrlOf,
  statusOf,
} from '../utils/complaint';
import {
  categoryLabel,
  formatDistance,
  mediaUrl,
  relativeTime,
  scorePercent,
} from '../utils/format';

const TITLE_MAX = 120;
const DESCRIPTION_MAX = 1200;
const DESCRIPTION_MIN = 20;

/** Pull one candidate out of whatever shape `check-duplicate` returns. */
function candidateParts(candidate) {
  if (!candidate) return null;
  const existing = candidate.complaint || candidate.existing || candidate;
  const id = idOf(existing) || idOf(candidate);
  if (!id) return null;
  const score = [candidate.finalScore, candidate.score, candidate.similarity].find((value) =>
    Number.isFinite(Number(value)),
  );
  return {
    id,
    existing,
    score: score === undefined ? null : Number(score),
    distance: distanceOf(candidate) ?? distanceOf(existing),
  };
}

export default function Report() {
  const toast = useToast();
  const geo = useGeolocation({ immediate: true });

  /* -------------------------------------------------------- form + inputs */
  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors },
  } = useForm({ defaultValues: { title: '', description: '' } });

  const [place, setPlace] = useState(null); // { latitude, longitude, address }
  const [image, setImage] = useState(null);
  const [audio, setAudio] = useState(null);
  const [placeError, setPlaceError] = useState('');

  const title = watch('title') || '';
  const description = watch('description') || '';

  /* ----------------------------------------------------------- submission */
  const [busy, setBusy] = useState(null); // 'submit' | 'retry' | 'anyway'
  const [uploaded, setUploaded] = useState(0);
  const [submitError, setSubmitError] = useState(null);
  const [submission, setSubmission] = useState(null); // { complaintId, room }
  const [sent, setSent] = useState(null); // the payload that is being processed

  // Reused only when a POST did not come back, so a retry cannot file twice.
  const keyRef = useRef(newIdempotencyKey());

  /* ------------------------------------------------ seed the pin from GPS */
  useEffect(() => {
    if (!geo.position || place) return;
    setPlace({
      latitude: geo.position.latitude,
      longitude: geo.position.longitude,
      address: '',
    });
    // Only the first fix seeds the pin; after that the person owns it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geo.position]);

  /* --------------------------------------------- recap thumbnail while live */
  const [recapPreview, setRecapPreview] = useState('');
  useEffect(() => {
    const file = sent?.image;
    if (!file) {
      setRecapPreview('');
      return undefined;
    }
    const url = URL.createObjectURL(file);
    setRecapPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [sent]);

  /* ------------------------------------------------ pre-submit duplicate look */
  const [precheck, setPrecheck] = useState(null);
  const [precheckDismissed, setPrecheckDismissed] = useState(false);

  const ready =
    title.trim().length >= 6 &&
    description.trim().length >= DESCRIPTION_MIN &&
    Number.isFinite(place?.latitude);

  useEffect(() => {
    if (submission || precheckDismissed || !ready) {
      setPrecheck(null);
      return undefined;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => {
      checkDuplicate(
        {
          title: title.trim(),
          description: description.trim(),
          latitude: place.latitude,
          longitude: place.longitude,
        },
        { signal: controller.signal },
      )
        .then((data) => {
          if (controller.signal.aborted) return;
          const candidates = (Array.isArray(data?.candidates) ? data.candidates : [])
            .map(candidateParts)
            .filter(Boolean);
          setPrecheck(data?.band && data.band !== 'NEW' && candidates.length > 0
            ? { band: data.band, finalScore: data.finalScore, candidates }
            : null);
        })
        .catch(() => {
          // Advisory only. The pipeline runs the authoritative check on submit.
        });
    }, 1100);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [ready, title, description, place?.latitude, place?.longitude, submission, precheckDismissed]);

  /* -------------------------------------------------------------- posting */
  async function post(payload, { forceCreate = false, freshKey = false } = {}) {
    if (freshKey) keyRef.current = newIdempotencyKey();
    setSubmitError(null);
    setUploaded(0);

    const data = await createComplaint(
      { ...payload, forceCreate, idempotencyKey: keyRef.current },
      {
        onUploadProgress: (event) => {
          if (!event.total) return;
          setUploaded(Math.min(100, Math.round((event.loaded / event.total) * 100)));
        },
      },
    );

    return {
      complaintId: data?.complaintId || data?.id || data?._id,
      room: data?.room,
    };
  }

  async function onSubmit(values) {
    if (!Number.isFinite(place?.latitude) || !Number.isFinite(place?.longitude)) {
      setPlaceError('Drop the pin where the problem is before sending.');
      document.getElementById('cc-report-place')?.scrollIntoView({ block: 'center' });
      return;
    }
    setPlaceError('');

    const payload = {
      title: values.title.trim(),
      description: values.description.trim(),
      latitude: place.latitude,
      longitude: place.longitude,
      address: place.address || undefined,
      image: image || undefined,
      audio: audio || undefined,
    };

    setBusy('submit');
    try {
      const next = await post(payload);
      if (!next.complaintId) throw new Error('The service accepted the report but returned no id.');
      setSent(payload);
      setSubmission(next);
      setPrecheck(null);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (error) {
      // Same key on the next attempt: if this request did land, the server
      // recognises it instead of filing a second report.
      setSubmitError(error?.message || 'We could not send your report.');
    } finally {
      setBusy(null);
    }
  }

  /** After a hard pipeline failure the report exists, so a retry needs a new key. */
  const handleRetry = useCallback(async () => {
    if (!sent) return;
    setBusy('retry');
    setSubmission(null);
    try {
      const next = await post(sent, { freshKey: true });
      if (!next.complaintId) throw new Error('The service accepted the report but returned no id.');
      setSubmission(next);
    } catch (error) {
      setSubmitError(error?.message || 'We could not send your report.');
    } finally {
      setBusy(null);
    }
  }, [sent]);

  /** "No, mine is different" on a POSSIBLE band — file it as its own report. */
  const handleSubmitAnyway = useCallback(async () => {
    if (!sent) return;
    setBusy('anyway');
    setSubmission(null);
    try {
      const next = await post(sent, { forceCreate: true, freshKey: true });
      if (!next.complaintId) throw new Error('The service accepted the report but returned no id.');
      setSubmission(next);
      toast.info('Filing it separately', 'We are processing your report as a new issue.');
    } catch (error) {
      setSubmitError(error?.message || 'We could not send your report.');
    } finally {
      setBusy(null);
    }
  }, [sent, toast]);

  const handleReset = useCallback(() => {
    keyRef.current = newIdempotencyKey();
    setSubmission(null);
    setSent(null);
    setSubmitError(null);
    setUploaded(0);
    setImage(null);
    setAudio(null);
    setPrecheck(null);
    setPrecheckDismissed(false);
    reset({ title: '', description: '' });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [reset]);

  const handleSubmitted = useCallback(
    (complaint) => {
      toast.success(
        'Report filed',
        complaint?.category
          ? `Logged as ${categoryLabel(complaint.category)}. You will be notified as it moves.`
          : 'You will be notified as it moves.',
      );
    },
    [toast],
  );

  const handleFailed = useCallback(
    (payload) => {
      toast.error('Processing stopped', payload?.message || 'Your report could not be filed.');
    },
    [toast],
  );

  const handleDuplicateFound = useCallback(() => {
    toast.info('Similar report found', 'Support the existing one, or file yours separately.');
  }, [toast]);

  /* --------------------------------------------------------------- render */

  if (submission?.complaintId) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-6 sm:px-6 sm:py-8">
        <ProcessingTimeline
          complaintId={submission.complaintId}
          room={submission.room}
          onSubmitted={handleSubmitted}
          onDuplicateFound={handleDuplicateFound}
          onFailed={handleFailed}
          onRetry={handleRetry}
          onSubmitAnyway={handleSubmitAnyway}
          submittingAnyway={busy === 'anyway'}
          onReset={handleReset}
        />

        {sent ? (
          <section className="card-hair mt-4 p-4 sm:p-5">
            <p className="eyebrow text-stone-400">What you sent</p>
            <div className="mt-3 flex gap-3.5">
              {recapPreview ? (
                <img
                  src={recapPreview}
                  alt="The photo you attached"
                  className="h-20 w-20 shrink-0 rounded-xl object-cover"
                />
              ) : null}
              <div className="min-w-0">
                <h2 className="font-display text-[1rem] font-semibold leading-snug tracking-tight text-ink">
                  {sent.title}
                </h2>
                <p className="mt-1 line-clamp-3 text-[0.85rem] leading-relaxed text-stone-500">
                  {sent.description}
                </p>
                <p className="mt-2 flex items-center gap-1.5 text-micro text-stone-400">
                  <Icon name="map-pin" size={12} />
                  {sent.address || `${sent.latitude.toFixed(5)}, ${sent.longitude.toFixed(5)}`}
                </p>
                {sent.audio ? (
                  <p className="mt-1 flex items-center gap-1.5 text-micro text-stone-400">
                    <Icon name="mic" size={12} />
                    Voice note attached
                  </p>
                ) : null}
              </div>
            </div>
          </section>
        ) : null}

        {submitError ? (
          <p role="alert" className="mt-3 text-sm font-semibold text-status-failed">
            {submitError}
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-6 sm:px-6 sm:py-8">
      {/* ------------------------------------------------------------ intro */}
      <header>
        <p className="eyebrow">New report</p>
        <h1 className="mt-2 font-display text-display-md font-semibold leading-[1.08] tracking-tight text-ink">
          What needs fixing?
        </h1>
        <p className="mt-2.5 max-w-xl text-[0.95rem] leading-relaxed text-stone-500">
          Describe it in your own words. You do not need to pick a category or know which department
          is responsible — that is worked out for you the moment you send it.
        </p>
      </header>

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-7 space-y-4">
        {/* ------------------------------------------------- 1. the problem */}
        <section className="card p-4 sm:p-6">
          <StepHeading
            step={1}
            title="Describe the problem"
            blurb="A clear first line and a couple of sentences is plenty."
          />

          <div className="mt-5 space-y-4">
            <TextField
              label="One-line summary"
              placeholder="Deep pothole near the bus stop"
              maxLength={TITLE_MAX}
              autoComplete="off"
              suffix={`${title.length}/${TITLE_MAX}`}
              error={errors.title?.message}
              {...register('title', {
                required: 'Give the issue a short title.',
                minLength: { value: 6, message: 'A few more words, please.' },
                maxLength: { value: TITLE_MAX, message: `Keep it under ${TITLE_MAX} characters.` },
              })}
            />

            <div>
              <div className="flex items-baseline justify-between gap-3">
                <label htmlFor="cc-description" className="label">
                  What is happening?
                </label>
                <span
                  className={cn(
                    'data text-stone-400',
                    description.length > DESCRIPTION_MAX - 100 && 'text-marigold-600',
                  )}
                >
                  {description.length}/{DESCRIPTION_MAX}
                </span>
              </div>
              <textarea
                id="cc-description"
                rows={5}
                maxLength={DESCRIPTION_MAX}
                placeholder="How long has it been there? Is anyone at risk? Anything that helps the crew find it."
                aria-invalid={errors.description ? 'true' : undefined}
                aria-describedby={
                  errors.description ? 'cc-description-error' : 'cc-description-hint'
                }
                className={cn('field resize-y', errors.description && 'field-error')}
                {...register('description', {
                  required: 'Tell us what is happening.',
                  minLength: {
                    value: DESCRIPTION_MIN,
                    message: `At least ${DESCRIPTION_MIN} characters — detail is what makes it fixable.`,
                  },
                })}
              />
              {errors.description ? (
                <p id="cc-description-error" className="error-text" role="alert">
                  <Icon name="alert" size={12} />
                  {errors.description.message}
                </p>
              ) : (
                <p id="cc-description-hint" className="hint">
                  Written in Tamil or English — both are read correctly.
                </p>
              )}
            </div>

            <VoiceRecorder value={audio} onChange={setAudio} />
          </div>
        </section>

        {/* --------------------------------------------------- 2. the place */}
        <section id="cc-report-place" className="card p-4 sm:p-6">
          <StepHeading
            step={2}
            title="Where is it?"
            blurb="Accuracy here decides which ward and department gets the job."
          />

          <div className="mt-5">
            <LocationPicker
              value={place}
              onChange={(next) => {
                setPlace(next);
                setPlaceError('');
                setPrecheckDismissed(false);
              }}
              error={Boolean(placeError)}
              describedBy="cc-place-hint"
              className="h-72"
            />
            {placeError ? (
              <p className="error-text" role="alert">
                <Icon name="alert" size={12} />
                {placeError}
              </p>
            ) : null}
            {geo.isFallback && !place ? (
              <p className="hint">
                We could not read your location yet, so the map is centred on Chennai. Tap the map to
                place the pin.
              </p>
            ) : null}
          </div>
        </section>

        {/* --------------------------------------------------- 3. the photo */}
        <section className="card p-4 sm:p-6">
          <StepHeading
            step={3}
            title="Show us"
            blurb="A photo is compared against nearby reports to spot duplicates automatically."
          />
          <div className="mt-5">
            <ImageUploader value={image} onChange={setImage} />
          </div>
        </section>

        {/* ------------------------------------------- advisory duplicate look */}
        {precheck ? (
          <section className="card overflow-hidden animate-slide-up">
            <div className="flex items-start gap-2.5 bg-marigold-50 px-4 py-3 sm:px-6">
              <Icon name="info" size={17} className="mt-0.5 shrink-0 text-marigold-600" />
              <div className="min-w-0">
                <p className="text-[0.9rem] font-semibold text-ink">
                  {precheck.band === 'DUPLICATE'
                    ? 'This looks like something already reported nearby'
                    : 'Someone may have reported this already'}
                </p>
                <p className="mt-0.5 text-[0.82rem] leading-relaxed text-stone-600">
                  Supporting the existing report carries more weight than a second one.
                  {Number.isFinite(precheck.finalScore)
                    ? ` Closest match: ${scorePercent(precheck.finalScore)} similar.`
                    : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPrecheckDismissed(true)}
                className="ml-auto shrink-0 rounded-full p-1.5 text-stone-400 transition hover:bg-marigold-100 hover:text-ink"
                aria-label="Dismiss this suggestion"
              >
                <Icon name="x" size={15} />
              </button>
            </div>

            <ul className="divide-y divide-stone-200">
              {precheck.candidates.slice(0, 2).map((candidate) => {
                const photo = imageUrlOf(candidate.existing);
                return (
                  <li key={candidate.id}>
                    <Link
                      to={`/complaints/${candidate.id}`}
                      className="flex items-center gap-3 px-4 py-3 transition hover:bg-stone-50 sm:px-6"
                    >
                      <span className="h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-stone-100">
                        {photo ? (
                          <img
                            src={mediaUrl(photo)}
                            alt=""
                            loading="lazy"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <span className="kolam block h-full w-full" />
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[0.88rem] font-semibold text-ink">
                          {candidate.existing?.title ||
                            categoryLabel(categoryOf(candidate.existing))}
                        </span>
                        <span className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1">
                          <StatusBadge status={statusOf(candidate.existing)} size="sm" />
                          {candidate.distance !== null && candidate.distance !== undefined ? (
                            <span className="data text-stone-400">
                              {formatDistance(candidate.distance)} away
                            </span>
                          ) : null}
                          <span className="data text-stone-400">
                            {relativeTime(candidate.existing?.createdAt)}
                          </span>
                        </span>
                      </span>
                      <Icon name="chevron-right" size={16} className="shrink-0 text-stone-300" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ) : null}

        {/* ------------------------------------------------------- send it */}
        {submitError ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-2xl bg-status-failed/10 px-4 py-3.5 text-[0.85rem] font-medium text-status-failed"
          >
            <Icon name="alert-triangle" size={16} className="mt-0.5 shrink-0" />
            <span>
              {submitError}
              <span className="mt-1 block font-normal text-stone-600">
                Nothing was filed. Sending again is safe — we reuse the same submission key so you
                cannot end up with two reports.
              </span>
            </span>
          </div>
        ) : null}

        <div className="sticky bottom-20 z-10 md:bottom-4">
          <div className="card flex flex-wrap items-center gap-3 p-3.5">
            <button
              type="submit"
              disabled={busy === 'submit'}
              className="btn btn-accent btn-lg flex-1 sm:flex-none"
            >
              {busy === 'submit' ? (
                <>
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-teal-800/30 border-t-teal-800" />
                  {uploaded > 0 && uploaded < 100 ? `Uploading ${uploaded}%` : 'Sending'}
                </>
              ) : (
                <>
                  <Icon name="send" size={17} />
                  Send report
                </>
              )}
            </button>
            <p className="min-w-0 flex-1 text-micro leading-relaxed text-stone-500">
              You will watch the six pipeline stages run live on the next screen.
            </p>
          </div>
        </div>
      </form>

      {/* --------------------------------------------------- what happens next */}
      <section className="mt-8">
        <h2 className="eyebrow text-stone-400">What happens the moment you send</h2>
        <ol className="mt-3 grid gap-2.5 sm:grid-cols-2">
          {PIPELINE_STAGES.map((stage, index) => (
            <li key={stage.key} className="card-hair flex items-start gap-3 p-3.5">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-teal-600">
                <Icon name={stage.icon} size={15} />
              </span>
              <div className="min-w-0">
                <p className="text-[0.85rem] font-semibold text-ink">
                  <span className="data mr-1.5 text-stone-400">{index + 1}</span>
                  {stage.label}
                </p>
                <p className="mt-0.5 text-micro leading-relaxed text-stone-500">{stage.blurb}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}

function StepHeading({ step, title, blurb }) {
  return (
    <div className="flex items-start gap-3">
      <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-teal-500 font-display text-[0.8rem] font-bold text-white">
        {step}
      </span>
      <div>
        <h2 className="font-display text-[1.15rem] font-semibold leading-snug tracking-tight text-ink">
          {title}
        </h2>
        <p className="mt-0.5 text-[0.84rem] leading-relaxed text-stone-500">{blurb}</p>
      </div>
    </div>
  );
}
