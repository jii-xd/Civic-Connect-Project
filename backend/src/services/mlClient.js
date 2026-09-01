/**
 * ML service client with timeout and circuit breaker (CONTRACT.md §6).
 *
 * Every method returns `null` on failure so the pipeline can gracefully fall
 * back to rule-based alternatives.
 */
import config from '../config/index.js';

const cfg = config();

/* ---------------------------------------------------------------- circuit breaker */

let failures = 0;
let circuitOpenUntil = 0;

function isCircuitOpen() {
  if (failures < cfg.mlBreakerThreshold) return false;
  if (Date.now() > circuitOpenUntil) {
    // Half-open: allow one attempt
    failures = cfg.mlBreakerThreshold - 1;
    return false;
  }
  return true;
}

function recordSuccess() {
  failures = 0;
}

function recordFailure() {
  failures++;
  if (failures >= cfg.mlBreakerThreshold) {
    circuitOpenUntil = Date.now() + cfg.mlBreakerResetMs;
    console.warn(`[ml] Circuit breaker OPEN — ML calls blocked for ${cfg.mlBreakerResetMs}ms`);
  }
}

/* ---------------------------------------------------------------- HTTP helper */

async function mlFetch(path, body, { timeout, isFormData = false } = {}) {
  if (!cfg.mlEnabled) return null;
  if (isCircuitOpen()) {
    console.warn(`[ml] Circuit open — skipping ${path}`);
    return null;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout || cfg.mlTimeoutMs);

  try {
    const headers = {};
    let fetchBody;

    if (isFormData) {
      // body is already a FormData-like object or Blob
      fetchBody = body;
    } else {
      headers['Content-Type'] = 'application/json';
      fetchBody = JSON.stringify(body);
    }

    const response = await fetch(`${cfg.mlServiceUrl}${path}`, {
      method: 'POST',
      headers,
      body: fetchBody,
      signal: controller.signal,
    });

    clearTimeout(timer);

    if (!response.ok) {
      const text = await response.text().catch(() => '');
      console.error(`[ml] ${path} returned ${response.status}: ${text}`);
      recordFailure();
      return null;
    }

    const data = await response.json();
    recordSuccess();
    return data;
  } catch (err) {
    clearTimeout(timer);
    if (err.name === 'AbortError') {
      console.error(`[ml] ${path} timed out after ${timeout || cfg.mlTimeoutMs}ms`);
    } else {
      console.error(`[ml] ${path} failed:`, err.message);
    }
    recordFailure();
    return null;
  }
}

/* ---------------------------------------------------------------- public API */

/**
 * POST /embed  { texts: [str] } → { embeddings: [[float]], dim, model }
 */
export async function embed(texts) {
  if (!cfg.featureSemantic) return null;
  return mlFetch('/embed', { texts });
}

/**
 * POST /rerank  { query, documents } → { scores: [float], model }
 */
export async function rerank(query, documents) {
  if (!cfg.featureRerank) return null;
  return mlFetch('/rerank', { query, documents });
}

/**
 * POST /image-embed  multipart file → { embedding, dim, model }
 */
export async function imageEmbed(buffer, filename, mimetype) {
  if (!cfg.featureImageSimilarity) return null;
  const { FormData, Blob } = await import('node:buffer');
  const form = new FormData();
  form.append('file', new Blob([buffer], { type: mimetype }), filename);
  return mlFetch('/image-embed', form, { isFormData: true });
}

/**
 * POST /transcribe  multipart file → { text, language, durationSec, model }
 */
export async function transcribe(buffer, filename, mimetype) {
  if (!cfg.featureTranscription) return null;
  const { FormData, Blob } = await import('node:buffer');
  const form = new FormData();
  form.append('file', new Blob([buffer], { type: mimetype }), filename);
  return mlFetch('/transcribe', form, { isFormData: true, timeout: 120000 });
}

/**
 * POST /classify  { text, categories } → { labels: [{label, score}], model }
 */
export async function classify(text, categories) {
  return mlFetch('/classify', { text, categories });
}

/**
 * GET /health → { status, loaded }
 */
export async function healthCheck() {
  if (!cfg.mlEnabled) return { status: 'disabled' };
  try {
    const response = await fetch(`${cfg.mlServiceUrl}/health`, { timeout: 5000 });
    if (!response.ok) return { status: 'unhealthy' };
    return await response.json();
  } catch {
    return { status: 'unreachable' };
  }
}
