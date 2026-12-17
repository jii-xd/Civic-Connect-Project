"""
Configuration for the CivicConnect AI ML service.

All settings come from the environment (see docker-compose.yml -> ml-service).
Nothing here requires a paid API: every default model is free, open-source and
runs on CPU.

IMPORTANT: `apply_runtime_env()` is executed at import time of this module.
Thread-count environment variables (OMP_NUM_THREADS, MKL_NUM_THREADS, ...) are
read by torch / ctranslate2 / OpenBLAS *when they are first imported*, so they
must be in os.environ before any of those libraries load. Since every module in
this service imports `app.config` before touching torch (all heavy imports are
deferred into the model loaders), importing this module first is enough.
"""

from __future__ import annotations

import logging
import os
from functools import lru_cache
from typing import List, Set

from pydantic import AliasChoices, Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

LOGGER = logging.getLogger("civicconnect.ml.config")

# Canonical capability keys. These are the keys used by /health and by PRELOAD.
MODEL_KEYS = ("embed", "rerank", "image", "transcribe", "classify")


class Settings(BaseSettings):
    """Environment-driven settings.

    Field names map case-insensitively to environment variables, e.g.
    `embed_model` <- EMBED_MODEL, `omp_num_threads` <- OMP_NUM_THREADS.
    """

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
        protected_namespaces=(),
    )

    # ---------------- service ----------------
    service_name: str = "civicconnect-ml"
    service_version: str = "1.0.0"
    # Read from ML_HOST / ML_PORT, deliberately NOT from HOST / PORT: this repo
    # shares one .env with the Node backend, where PORT=5000 belongs to the API.
    host: str = Field(default="0.0.0.0", validation_alias=AliasChoices("ML_HOST"))
    port: int = Field(default=8000, validation_alias=AliasChoices("ML_PORT"))
    log_level: str = "INFO"
    # Comma separated list, or "*" for any origin. The service is internal-only,
    # so "*" is an acceptable default (nothing here is authenticated).
    cors_origins: str = "*"

    # ---------------- models ----------------
    # Text embeddings: 384-dim, ~90MB on disk, very fast on CPU.
    embed_model: str = "sentence-transformers/all-MiniLM-L6-v2"
    embed_batch_size: int = 32
    embed_max_seq_length: int = 0  # 0 = keep the model's own default

    # Cross-encoder reranker: outputs a single raw logit per (query, doc) pair.
    rerank_model: str = "cross-encoder/ms-marco-MiniLM-L-6-v2"
    rerank_batch_size: int = 16
    rerank_max_length: int = 512

    # open_clip image tower. ViT-B-32 / laion2b_s34b_b79k -> 512-dim embeddings.
    clip_model: str = "ViT-B-32"
    clip_pretrained: str = "laion2b_s34b_b79k"

    # OpenAI Whisper via HuggingFace transformers ASR pipeline (free, open-source, multilingual).
    whisper_model: str = "openai/whisper-small"
    whisper_compute_type: str = "int8"
    whisper_device: str = "cpu"
    whisper_beam_size: int = 1
    whisper_vad_filter: bool = True

    # Zero-shot classification (NLI). bart-large-mnli gives strong accuracy across civic categories.
    zeroshot_model: str = "facebook/bart-large-mnli"
    zeroshot_hypothesis_template: str = "This civic complaint is about {}."
    # False -> softmax across candidate labels (scores sum to 1, good for
    # picking a single category). True -> independent per-label probabilities.
    zeroshot_multi_label: bool = False

    # ---------------- runtime ----------------
    # Comma separated subset of MODEL_KEYS to warm up at boot. Empty = fully lazy.
    preload: str = ""
    # Hugging Face cache root (models are downloaded here on first use).
    hf_home: str = ""
    omp_num_threads: int = 4

    # ---------------- input limits ----------------
    max_texts: int = 256  # /embed batch cap
    max_documents: int = 256  # /rerank batch cap
    max_categories: int = 64  # /classify label cap
    max_text_chars: int = 8000  # per-string truncation guard
    max_image_mb: int = 12
    max_audio_mb: int = 25
    image_fetch_timeout_sec: float = 10.0

    @field_validator("log_level")
    @classmethod
    def _upper_log_level(cls, value: str) -> str:
        return (value or "INFO").upper()

    @property
    def preload_keys(self) -> Set[str]:
        """PRELOAD parsed into a validated set of model keys."""
        raw = (self.preload or "").replace(";", ",")
        keys: Set[str] = set()
        for part in raw.split(","):
            key = part.strip().lower()
            if not key:
                continue
            if key in ("all", "*"):
                return set(MODEL_KEYS)
            if key in MODEL_KEYS:
                keys.add(key)
            else:
                LOGGER.warning("PRELOAD contains unknown model key %r - ignored", key)
        return keys

    @property
    def cors_origin_list(self) -> List[str]:
        raw = (self.cors_origins or "").strip()
        if not raw or raw == "*":
            return ["*"]
        return [origin.strip() for origin in raw.split(",") if origin.strip()]

    @property
    def max_image_bytes(self) -> int:
        return max(1, self.max_image_mb) * 1024 * 1024

    @property
    def max_audio_bytes(self) -> int:
        return max(1, self.max_audio_mb) * 1024 * 1024

    def hf_cache_subdir(self, name: str) -> str | None:
        """A dedicated cache dir under HF_HOME (used by faster-whisper)."""
        if not self.hf_home:
            return None
        path = os.path.join(self.hf_home, name)
        try:
            os.makedirs(path, exist_ok=True)
        except OSError as exc:  # pragma: no cover - depends on FS perms
            LOGGER.warning("Could not create cache dir %s: %s", path, exc)
            return None
        return path


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Process-wide singleton settings object."""
    return Settings()


def apply_runtime_env(settings: Settings | None = None) -> None:
    """Push thread/cache settings into os.environ before torch is imported.

    Idempotent: existing values that were explicitly set in the environment are
    respected for the thread knobs, so `OMP_NUM_THREADS=8 uvicorn ...` works.
    """
    settings = settings or get_settings()

    threads = str(max(1, int(settings.omp_num_threads)))
    for var in (
        "OMP_NUM_THREADS",
        "MKL_NUM_THREADS",
        "OPENBLAS_NUM_THREADS",
        "NUMEXPR_NUM_THREADS",
        "VECLIB_MAXIMUM_THREADS",
    ):
        os.environ.setdefault(var, threads)
    # Keep OMP_NUM_THREADS authoritative even if only that one was provided.
    os.environ["OMP_NUM_THREADS"] = threads

    # HuggingFace tokenizers fork warnings are noisy and the parallelism there
    # fights with our own thread pool.
    os.environ.setdefault("TOKENIZERS_PARALLELISM", "false")

    if settings.hf_home:
        os.environ["HF_HOME"] = settings.hf_home
        # Sentence-transformers respects SENTENCE_TRANSFORMERS_HOME first.
        os.environ.setdefault(
            "SENTENCE_TRANSFORMERS_HOME", os.path.join(settings.hf_home, "sentence-transformers")
        )
        try:
            os.makedirs(settings.hf_home, exist_ok=True)
        except OSError as exc:  # pragma: no cover - depends on FS perms
            LOGGER.warning("Could not create HF_HOME %s: %s", settings.hf_home, exc)


def setup_logging(settings: Settings | None = None) -> None:
    """Basic structured-ish logging to stdout."""
    settings = settings or get_settings()
    level = getattr(logging, settings.log_level, logging.INFO)
    logging.basicConfig(
        level=level,
        format="%(asctime)s %(levelname)-8s [%(name)s] %(message)s",
        datefmt="%Y-%m-%dT%H:%M:%S",
    )
    # Uvicorn access logs duplicate our own timing middleware; keep them at WARNING.
    logging.getLogger("uvicorn.access").setLevel(max(level, logging.WARNING))


# Applied at import time - see module docstring.
apply_runtime_env(get_settings())
