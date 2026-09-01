# ============================================================
# CivicConnect AI - ML service
# python:3.11-slim + CPU-only torch. No paid APIs, no GPU required.
#
#   docker build -t cc-ml ./ml-services
#   docker run --rm -p 8000:8000 -v cc-hf-cache:/cache/hf cc-ml
#
# Models are downloaded on first use into HF_HOME - mount that as a volume or
# every container restart re-downloads ~1-2GB.
# ============================================================
FROM python:3.11-slim

# ---------- system deps ----------
#   ffmpeg          : faster-whisper/av audio decoding (mp3, m4a, webm, opus...)
#   libglib2.0-0    : required by opencv-python-headless
#   libgomp1        : OpenMP runtime used by torch and ctranslate2
#   curl            : container healthcheck
# libgl1 is intentionally NOT installed: we use opencv-python-headless.
RUN apt-get update && apt-get install --no-install-recommends -y \
        ffmpeg \
        libglib2.0-0 \
        libgomp1 \
        curl \
    && rm -rf /var/lib/apt/lists/*

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    HF_HOME=/cache/hf \
    OMP_NUM_THREADS=4

WORKDIR /app

# ---------- python deps ----------
# Torch first, from the PyTorch CPU index, as its own layer: it is the biggest
# and slowest-changing dependency, so it stays cached across app rebuilds.
RUN pip install --no-cache-dir \
        --index-url https://download.pytorch.org/whl/cpu \
        torch==2.5.1+cpu

COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

# ---------- app ----------
COPY app ./app

# Non-root, with ownership of the model cache.
RUN useradd --create-home --uid 10001 mluser \
    && mkdir -p /cache/hf \
    && chown -R mluser:mluser /cache/hf /app
USER mluser

EXPOSE 8000

# start_period matters on a cold cache: the first PRELOAD can take minutes while
# models download. /health itself answers in milliseconds.
HEALTHCHECK --interval=30s --timeout=10s --retries=5 --start-period=180s \
    CMD curl -fsS http://localhost:8000/health || exit 1

# Single worker on purpose: each worker would hold its own full copy of every
# model in RAM. Scale with replicas behind a load balancer instead.
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "1"]
