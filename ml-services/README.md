# CivicConnect AI — ML Service

Python **FastAPI** microservice providing the five ML endpoints in
[`CONTRACT.md`](../CONTRACT.md) section 6: text embeddings, cross-encoder
reranking, CLIP image embeddings, speech-to-text and zero-shot classification.

Every model is **free, open-source and self-hosted**. There are no API keys, no
accounts and no paid services anywhere in this container — no OpenAI, Gemini,
Cohere or Deepgram. Everything runs on **CPU**.

The service is **internal-only**: it has no authentication and must not be exposed
to the public internet. In `docker-compose.yml` it is reachable by the Node backend
at `http://ml-service:8000` and is not published beyond the compose network unless
you map the port yourself.

---

## Endpoints

| Method | Path           | Request                                   | Response |
|--------|----------------|-------------------------------------------|----------|
| GET    | `/health`      | –                                         | `{status, loaded:{embed,rerank,image,transcribe,classify}}` |
| POST   | `/embed`       | `{texts:[str]}`                           | `{embeddings:[[float]], dim, model}` |
| POST   | `/rerank`      | `{query, documents:[str]}`                | `{scores:[float], model}` — each in `[0,1]` |
| POST   | `/image-embed` | multipart `file` **or** `{"imageUrl":…}`  | `{embedding:[float], dim, model}` |
| POST   | `/transcribe`  | multipart `file` (+ optional `language`)  | `{text, language, durationSec, model}` |
| POST   | `/classify`    | `{text, categories:[str]}`                | `{labels:[{label,score}], model}` |

Interactive docs (OpenAPI): <http://localhost:8000/docs>

### Behaviour worth knowing

- **`/embed`** returns L2-normalized vectors, so cosine similarity is a plain dot
  product. Batch cap: 256 texts; each text is truncated at 8000 characters.
- **`/rerank`** returns `{"scores": []}` for an empty `documents` list **without
  loading the model** — useful when the duplicate pipeline finds no candidates.
  Scores come back in the same order as the input documents (they are *not*
  sorted; sort on the caller's side and keep your own index mapping).
- **`/image-embed`** accepts a multipart upload *or* a JSON `imageUrl`. Both go
  through the identical OpenCV pipeline and return an L2-normalized vector.
- **`/transcribe`** auto-detects language; pass a `language` form field
  (`ta`, `en`, `hi`, …) to skip detection and save a little time.
- **`/classify`** takes the contract's enum strings (`ROAD_DAMAGE`) and returns
  those exact strings back, sorted by score descending. See
  [Why classify rewrites your labels](#why-classify-rewrites-your-labels).

---

## Running locally (venv + uvicorn)

Requires **Python 3.11** (3.10 also works) and `ffmpeg` on your PATH for audio.

```bash
cd ml-services

python -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate

pip install --upgrade pip
pip install -r requirements.txt    # pulls the CPU-only torch wheel

uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

Then:

```bash
curl http://localhost:8000/health
# {"status":"ok","loaded":{"embed":false,"rerank":false,"image":false,"transcribe":false,"classify":false}}

curl -X POST http://localhost:8000/embed \
  -H 'Content-Type: application/json' \
  -d '{"texts":["Huge pothole near Anna Nagar bus depot"]}'

curl -X POST http://localhost:8000/rerank \
  -H 'Content-Type: application/json' \
  -d '{"query":"pothole on 2nd avenue","documents":["big pothole on 2nd ave","garbage not collected"]}'

curl -X POST http://localhost:8000/classify \
  -H 'Content-Type: application/json' \
  -d '{"text":"Street light has not worked for a week","categories":["ROAD_DAMAGE","STREETLIGHT","GARBAGE","OTHER"]}'

# image: upload or URL
curl -X POST http://localhost:8000/image-embed -F 'file=@pothole.jpg'
curl -X POST http://localhost:8000/image-embed \
  -H 'Content-Type: application/json' -d '{"imageUrl":"http://localhost:5000/uploads/x.jpg"}'

# audio
curl -X POST http://localhost:8000/transcribe -F 'file=@complaint.m4a'
```

`ffmpeg` install, if you need it:

```bash
sudo apt-get install ffmpeg     # Debian/Ubuntu
brew install ffmpeg             # macOS
winget install Gyan.FFmpeg      # Windows
```

## Running via Docker

```bash
# from the repo root
docker compose --profile ml up -d ml-service
docker compose logs -f ml-service
```

Or standalone:

```bash
docker build -t cc-ml ./ml-services
docker run --rm -p 8000:8000 -v cc-hf-cache:/cache/hf cc-ml
```

**Always mount `HF_HOME` as a volume** (compose uses the `hf-cache` volume).
Without it, every container restart re-downloads ~1–2 GB of weights. The first
start is slow for that reason; subsequent starts are seconds.

---

## Configuration

All of these are read from the environment (defaults shown). The compose file sets
them for you.

| Variable | Default | Notes |
|----------|---------|-------|
| `EMBED_MODEL` | `sentence-transformers/all-MiniLM-L6-v2` | 384-dim |
| `RERANK_MODEL` | `cross-encoder/ms-marco-MiniLM-L-6-v2` | single-logit cross-encoder |
| `CLIP_MODEL` | `ViT-B-32` | open_clip architecture name |
| `CLIP_PRETRAINED` | `laion2b_s34b_b79k` | open_clip weight tag |
| `WHISPER_MODEL` | `base` | `tiny`/`base`/`small`/`medium`/`large-v3` |
| `WHISPER_COMPUTE_TYPE` | `int8` | CPU-friendly quantization |
| `ZEROSHOT_MODEL` | `typeform/distilbert-base-uncased-mnli` | any MNLI model |
| `ZEROSHOT_MULTI_LABEL` | `false` | `false` = softmax over labels (scores sum to 1) |
| `PRELOAD` | *(empty)* | comma-separated: `embed,rerank,image,transcribe,classify`, or `all` |
| `HF_HOME` | *(HF default)* | model cache dir — mount this |
| `OMP_NUM_THREADS` | `4` | CPU threads for torch / ctranslate2 |
| `LOG_LEVEL` | `INFO` | |
| `CORS_ORIGINS` | `*` | comma-separated list, or `*` |
| `ML_HOST` / `ML_PORT` | `0.0.0.0` / `8000` | only used by `python -m app.main` |
| `MAX_IMAGE_MB` | `12` | upload/download cap for `/image-embed` |
| `MAX_AUDIO_MB` | `25` | upload cap for `/transcribe` |

> The port is read from **`ML_PORT`**, deliberately *not* `PORT` — this repo shares
> one `.env` with the Node backend, where `PORT=5000` belongs to the API.

### Lazy loading and `PRELOAD`

Nothing is loaded at import time. The process boots in **~2 seconds even with a
completely cold model cache**, because every heavy import (`torch`,
`sentence_transformers`, `open_clip`, `faster_whisper`, `transformers`) lives
inside a loader function rather than at module scope.

- A model is loaded on **first request** to its endpoint.
- Anything in `PRELOAD` is warmed up by a **background thread** at startup, so the
  HTTP server answers immediately and you can watch progress via `/health`.
- Loads are guarded by a per-model lock with a double-check, so 20 concurrent
  first-requests trigger exactly **one** load, not 20.
- `/health` only reads cached state — it never triggers a load, so polling it is
  free and its booleans are an honest picture of current RAM use.

`PRELOAD=embed,rerank` (the compose default) is a good trade-off: the two models
on the hot duplicate-detection path are ready, while CLIP and Whisper — the memory
-hungry ones — stay unloaded until something actually needs them.

---

## Models, sizes and RAM

Measured as approximate **resident RSS added** by loading each model on x86-64 CPU,
including its torch buffers. Download size is the on-disk cache cost.

| Capability | Model | Download | RAM once loaded | Typical CPU latency |
|-----------|-------|---------:|----------------:|--------------------|
| `embed` | `all-MiniLM-L6-v2` (384-dim) | ~90 MB | **~150 MB** | 10–30 ms / short text |
| `rerank` | `ms-marco-MiniLM-L-6-v2` | ~90 MB | **~150 MB** | ~25 ms per (query, doc) pair |
| `image` | open_clip `ViT-B-32` / `laion2b_s34b_b79k` | ~600 MB | **~450 MB** | 80–200 ms / image |
| `transcribe` | `faster-whisper base`, int8 | ~150 MB | **~250 MB** | ~0.4–0.8× audio length |
| `classify` | `distilbert-base-uncased-mnli` | ~270 MB | **~350 MB** | ~40 ms × number of labels |

Plus a **~300 MB baseline** for the Python process, torch runtime and CTranslate2.

Practical totals:

| Scenario | Loaded | RAM |
|---|---|---|
| Idle (fully lazy, nothing loaded) | – | **~300 MB** |
| Text only (`PRELOAD=embed,rerank`) | embed + rerank | **~600 MB** |
| Text + classification | + classify | **~950 MB** |
| Everything loaded | all five | **~1.7 GB** |

Give the container **2 GB** if you expect all five to be used, or **1 GB** for the
text-only path. Note that `--workers N` multiplies all of this by N, since each
worker holds its own copy of every model — this is why the Dockerfile pins
`--workers 1`. Scale with **replicas**, not workers.

### Picking smaller models on constrained hardware

Everything is swappable by environment variable; no code changes.

**Low RAM (≈1 GB) / weak CPU** — halves audio memory and skips the heaviest models:

```env
WHISPER_MODEL=tiny                       # ~75MB download, ~120MB RAM, ~2x faster
ZEROSHOT_MODEL=valhalla/distilbart-mnli-12-1   # smaller, faster NLI
PRELOAD=embed
OMP_NUM_THREADS=2
```

Then set `FEATURE_IMAGE_SIMILARITY=false` in the backend's `.env` so CLIP is never
requested, and consider `CLASSIFIER_MODE=rules` to skip the NLI model entirely.

**Very low RAM (<512 MB)** — run text-only and let the backend fall back:

```env
PRELOAD=
```

with backend `FEATURE_IMAGE_SIMILARITY=false`, `FEATURE_TRANSCRIPTION=false`,
`CLASSIFIER_MODE=rules`. Only `embed` and `rerank` ever load (~600 MB peak).

**Better quality, more RAM** — if you have 4 GB+ and don't mind the latency:

```env
EMBED_MODEL=sentence-transformers/all-mpnet-base-v2       # 768-dim, ~420MB RAM
RERANK_MODEL=cross-encoder/ms-marco-MiniLM-L-12-v2        # slower, more accurate
WHISPER_MODEL=small                                       # much better Tamil/Hindi
ZEROSHOT_MODEL=MoritzLaurer/mDeBERTa-v3-base-mnli-xnli    # multilingual zero-shot
PRELOAD=embed,rerank,classify
OMP_NUM_THREADS=8
```

> **Changing `EMBED_MODEL` changes the embedding dimension.** Vectors already
> stored in Mongo/Qdrant were produced by the old model and are not comparable
> with the new ones. Re-embed existing complaints (admin *reprocess*) or recreate
> the Qdrant collection after switching.

For Tamil/Hindi voice complaints, `WHISPER_MODEL=small` is a noticeable accuracy
jump over `base` and is usually worth the extra ~350 MB.

---

## Implementation notes

### Rerank scores are sigmoid-normalized

`ms-marco` cross-encoders emit a **single raw logit** per (query, document) pair,
roughly in `[-11, +11]` — not a probability. The contract requires `[0,1]`, so we
run the tokenizer and model ourselves to get deterministic raw logits, then apply a
numerically-stable numpy sigmoid:

```
logit -11 -> 0.0000167     logit 0 -> 0.5     logit +11 -> 0.99998
```

We do the forward pass directly instead of calling `CrossEncoder.predict()` because
sentence-transformers applies `Sigmoid` internally for single-label models in some
versions and `Identity` in others, and the attribute controlling it was renamed
between major versions. Trusting `predict()` risks a **double sigmoid**, which
silently squashes every score into `[0.5, 0.73]` and would quietly wreck the
duplicate-detection thresholds in contract section 7. If the model internals are
ever unreachable we fall back to `predict()` and only sigmoid when the values are
outside `[0,1]`.

### Image preprocessing is explicit OpenCV

`/image-embed` does not use open_clip's torchvision transform. Instead:

1. `cv2.imdecode` (handles JPEG/PNG/WEBP/BMP/TIFF, drops alpha, honours EXIF rotation)
2. `cv2.cvtColor(BGR -> RGB)` — CLIP was trained on RGB; skipping this silently degrades similarity
3. resize so the **shorter side** is 224, preserving aspect ratio (bicubic up, area down)
4. **center crop** 224×224
5. scale to `[0,1]`, then CLIP's own mean/std normalization (read out of open_clip's
   transform at load time, so it always matches the weights)
6. HWC → NCHW, then `encode_image` and L2-normalize

The upside is that uploads and `imageUrl` fetches go through the byte-identical path,
and the service never depends on PIL's decoder for untrusted input.

### Why `/classify` rewrites your labels

Feeding `ROAD_DAMAGE` to an NLI model produces the hypothesis *"This civic complaint
is about ROAD_DAMAGE."* — SCREAMING_SNAKE_CASE tokenizes into fragments the model
never saw in training, and accuracy suffers badly.

So each enum is translated into a natural-language phrase before classification and
mapped back afterwards:

```
ROAD_DAMAGE   -> "damaged road surface, potholes or broken footpath"
WATER_SUPPLY  -> "drinking water supply, leaks or contaminated water"
UNKNOWN_THING -> "unknown thing"      (generic underscore -> space fallback)
```

Every category and subcategory in contract section 2 has a curated phrase in
`PHRASE_OVERRIDES` (`app/routers/classify.py`); anything unrecognized falls back to
the generic rule, so new taxonomy entries keep working without a code change.
**Callers always get their own exact strings back** — the rewriting is invisible.

---

## Error handling — what the Node backend sees

Every failure response has the same shape:

```json
{ "detail": "human-readable explanation" }
```

| Status | Meaning | What the backend should do |
|--------|---------|----------------------------|
| `400` | Bad input (empty list, oversized batch, undecodable image, missing file) | Fix the request; do **not** retry |
| `413` | Upload over `MAX_IMAGE_MB` / `MAX_AUDIO_MB` | Resize/re-encode; do not retry |
| `503` | Model failed to load, or inference failed | **Trip the breaker and fall back** |

The distinction is deliberate: `503` is the signal for "ML is unavailable, use the
documented fallback" (rule-based classification + BM25 lexical search), while `4xx`
means the request itself was wrong and retrying will not help.

The process **never dies** on a bad model or bad input:

- Model load failures raise `ModelLoadError` → `503`, and are **not cached**, so a
  transient problem (network blip during download, momentary OOM) is retried on the
  next request instead of poisoning the model slot permanently.
- A catch-all handler turns any unhandled exception into `503` + JSON.
- A failed `PRELOAD` is logged and the service still starts and serves.
- Non-finite (NaN/Inf) embeddings are rejected with `503` rather than returned as
  corrupt vectors that would silently break cosine similarity.

Because `/health` never triggers loads, `loaded:{...}` can legitimately be all
`false` on a healthy service — that means "nothing has been requested yet", not
"broken". Treat `status: "ok"` as liveness and the booleans as RAM telemetry.

### Integration checklist

- `ML_SERVICE_URL=http://ml-service:8000` (compose) or `http://localhost:8000` (local).
- Keep `ML_TIMEOUT_MS` generous (60 s default is right). The **first** request to a
  cold endpoint pays the model load — up to minutes if the weights are still
  downloading. Everything after that is fast. `PRELOAD` moves this cost to startup.
- Log timing is available on every response as the `X-Process-Time-Ms` header.
- Send batches to `/embed` rather than one text per call — 32 texts in one request
  is dramatically faster than 32 requests.
- `ML_ENABLED=false` on the backend bypasses this service entirely; the app runs on
  rule-based classification and BM25 search with no loss of function, only quality.
