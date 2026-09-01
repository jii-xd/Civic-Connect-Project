"""
Thread-safe lazy model registry.

Design goals (see task requirements 2, 3, 4):

* The process must boot in seconds even with a cold Hugging Face cache, so every
  heavy import (torch, sentence_transformers, open_clip, faster_whisper,
  transformers) happens *inside* a loader function, never at module import time.
* A model is loaded on first use. If it is listed in PRELOAD it is warmed up by a
  background thread at startup instead (the HTTP server still serves immediately).
* Concurrent requests must not double-load a multi-hundred-megabyte model, so
  each key has its own lock and we re-check the cache after acquiring it.
* /health must report what is resident *without* triggering a load.
* A load or inference failure must never kill the process: loaders raise
  ModelLoadError which the routers translate into HTTP 503.
"""

from __future__ import annotations

import logging
import threading
import time
from contextlib import contextmanager
from typing import Any, Callable, Dict, Iterator, Optional

from app.config import MODEL_KEYS, Settings, get_settings

LOGGER = logging.getLogger("civicconnect.ml.registry")

# CLIP's normalization constants (used as a fallback if we cannot introspect the
# torchvision transform that open_clip builds).
OPENAI_CLIP_MEAN = (0.48145466, 0.4578275, 0.40821073)
OPENAI_CLIP_STD = (0.26862954, 0.26130258, 0.27577711)
DEFAULT_CLIP_IMAGE_SIZE = 224


class ModelLoadError(RuntimeError):
    """Raised when a model cannot be loaded (missing files, OOM, no network...)."""


class InferenceError(RuntimeError):
    """Raised when a loaded model fails during inference."""


@contextmanager
def timed(label: str, logger: logging.Logger = LOGGER) -> Iterator[Callable[[], float]]:
    """Log the wall-clock duration of a block; yields an elapsed-ms getter."""
    start = time.perf_counter()
    elapsed_ms = 0.0

    def get_elapsed() -> float:
        if elapsed_ms:
            return elapsed_ms
        return (time.perf_counter() - start) * 1000.0

    try:
        yield get_elapsed
    finally:
        elapsed_ms = (time.perf_counter() - start) * 1000.0
        logger.info("%s took %.1f ms", label, elapsed_ms)


class ImageEncoder:
    """A loaded open_clip image tower plus the preprocessing constants we need.

    We deliberately do *not* use open_clip's torchvision `preprocess` pipeline at
    request time - the contract asks for OpenCV preprocessing - but we do read
    the mean/std/image-size out of it so our manual pipeline matches the weights.
    """

    __slots__ = ("model", "mean", "std", "image_size", "embed_dim", "name")

    def __init__(self, model: Any, mean, std, image_size: int, embed_dim: int, name: str):
        self.model = model
        self.mean = mean
        self.std = std
        self.image_size = image_size
        self.embed_dim = embed_dim
        self.name = name


class ModelRegistry:
    """Lazy, thread-safe singleton cache for every model this service uses."""

    def __init__(self, settings: Optional[Settings] = None) -> None:
        self._settings = settings or get_settings()
        self._models: Dict[str, Any] = {}
        self._load_ms: Dict[str, float] = {}
        self._last_error: Dict[str, str] = {}
        # One load lock per key so loading the whisper model does not block
        # someone else loading the embedder.
        self._load_locks: Dict[str, threading.Lock] = {k: threading.Lock() for k in MODEL_KEYS}
        # Inference locks for backends that are not safe to call concurrently
        # (faster-whisper / transformers pipelines).
        self._infer_locks: Dict[str, threading.Lock] = {k: threading.Lock() for k in MODEL_KEYS}
        self._torch_configured = False
        self._torch_lock = threading.Lock()

    # ------------------------------------------------------------------
    # introspection (never loads anything)
    # ------------------------------------------------------------------
    @property
    def settings(self) -> Settings:
        return self._settings

    def is_loaded(self, key: str) -> bool:
        return key in self._models

    def loaded_map(self) -> Dict[str, bool]:
        """Booleans for /health, in the contract's key order."""
        return {key: key in self._models for key in MODEL_KEYS}

    def load_times_ms(self) -> Dict[str, float]:
        return dict(self._load_ms)

    def last_error(self, key: str) -> Optional[str]:
        return self._last_error.get(key)

    def model_name(self, key: str) -> str:
        """The identifier echoed back in the `model` field of each response."""
        s = self._settings
        if key == "embed":
            return s.embed_model
        if key == "rerank":
            return s.rerank_model
        if key == "image":
            return f"{s.clip_model}/{s.clip_pretrained}"
        if key == "transcribe":
            return f"faster-whisper-{s.whisper_model}"
        if key == "classify":
            return s.zeroshot_model
        raise KeyError(key)

    def inference_lock(self, key: str) -> threading.Lock:
        return self._infer_locks[key]

    # ------------------------------------------------------------------
    # loading
    # ------------------------------------------------------------------
    def get(self, key: str) -> Any:
        """Return the model for `key`, loading it on first use.

        Raises ModelLoadError if loading fails. Safe to call from many threads.
        """
        if key not in self._load_locks:
            raise KeyError(f"unknown model key: {key}")

        # Fast path: dict reads are atomic in CPython, no lock needed.
        cached = self._models.get(key)
        if cached is not None:
            return cached

        with self._load_locks[key]:
            # Someone may have loaded it while we waited for the lock.
            cached = self._models.get(key)
            if cached is not None:
                return cached

            loader = self._LOADERS[key]
            name = self.model_name(key)
            LOGGER.info("Loading model %r (%s) ...", key, name)
            start = time.perf_counter()
            try:
                model = loader(self)
            except Exception as exc:  # noqa: BLE001 - we must not crash the process
                elapsed = (time.perf_counter() - start) * 1000.0
                message = f"{type(exc).__name__}: {exc}"
                self._last_error[key] = message
                LOGGER.exception(
                    "Failed to load model %r (%s) after %.1f ms", key, name, elapsed
                )
                raise ModelLoadError(
                    f"Model '{key}' ({name}) could not be loaded: {message}"
                ) from exc

            elapsed = (time.perf_counter() - start) * 1000.0
            self._models[key] = model
            self._load_ms[key] = elapsed
            self._last_error.pop(key, None)
            LOGGER.info("Loaded model %r (%s) in %.1f ms", key, name, elapsed)
            return model

    def preload(self) -> Dict[str, bool]:
        """Warm up everything listed in PRELOAD. Failures are logged, not raised."""
        keys = self._settings.preload_keys
        if not keys:
            LOGGER.info("PRELOAD is empty - all models load lazily on first request")
            return {}

        results: Dict[str, bool] = {}
        # Preload in the contract's order for deterministic logs.
        for key in MODEL_KEYS:
            if key not in keys:
                continue
            try:
                self.get(key)
                results[key] = True
            except ModelLoadError as exc:
                results[key] = False
                LOGGER.error("Preload of %r failed (service stays up): %s", key, exc)
        LOGGER.info("Preload finished: %s", results)
        return results

    # ------------------------------------------------------------------
    # torch runtime config
    # ------------------------------------------------------------------
    def _configure_torch(self) -> Any:
        """Import torch once and pin its CPU thread count."""
        import torch  # deferred import - keeps boot fast

        if not self._torch_configured:
            with self._torch_lock:
                if not self._torch_configured:
                    threads = max(1, int(self._settings.omp_num_threads))
                    try:
                        torch.set_num_threads(threads)
                        # Inter-op parallelism can only be set once per process.
                        try:
                            torch.set_num_interop_threads(max(1, threads // 2))
                        except RuntimeError:
                            pass
                    except Exception as exc:  # noqa: BLE001
                        LOGGER.warning("Could not set torch thread counts: %s", exc)
                    torch.set_grad_enabled(False)
                    LOGGER.info(
                        "torch %s configured for CPU with %d threads", torch.__version__, threads
                    )
                    self._torch_configured = True
        return torch

    # ------------------------------------------------------------------
    # individual loaders
    # ------------------------------------------------------------------
    def _load_embed(self) -> Any:
        self._configure_torch()
        from sentence_transformers import SentenceTransformer

        s = self._settings
        model = SentenceTransformer(s.embed_model, device="cpu")
        if s.embed_max_seq_length and s.embed_max_seq_length > 0:
            model.max_seq_length = s.embed_max_seq_length
        model.eval()
        LOGGER.info(
            "Embedder ready: dim=%s max_seq_length=%s",
            model.get_sentence_embedding_dimension(),
            getattr(model, "max_seq_length", "?"),
        )
        return model

    def _load_rerank(self) -> Any:
        torch = self._configure_torch()
        from sentence_transformers import CrossEncoder

        s = self._settings
        cross_encoder = CrossEncoder(s.rerank_model, max_length=s.rerank_max_length, device="cpu")

        # ms-marco cross-encoders have num_labels == 1 and sentence-transformers
        # helpfully applies Sigmoid inside .predict(). We do the normalization
        # ourselves with numpy (single source of truth, and it lets us log the
        # raw logits), so neutralize the built-in activation on whichever
        # attribute this library version uses.
        identity = torch.nn.Identity()
        for attr in ("default_activation_function", "activation_fct", "activation_fn"):
            if hasattr(cross_encoder, attr):
                try:
                    setattr(cross_encoder, attr, identity)
                except Exception as exc:  # noqa: BLE001 - property may be read-only
                    LOGGER.debug("Could not override CrossEncoder.%s: %s", attr, exc)

        inner = getattr(cross_encoder, "model", None)
        if inner is not None:
            inner.eval()
        num_labels = getattr(getattr(cross_encoder, "config", None), "num_labels", None)
        if num_labels is None and inner is not None:
            num_labels = getattr(getattr(inner, "config", None), "num_labels", None)
        LOGGER.info("Reranker ready: num_labels=%s max_length=%s", num_labels, s.rerank_max_length)
        return cross_encoder

    def _load_image(self) -> ImageEncoder:
        torch = self._configure_torch()
        import open_clip

        s = self._settings
        model, _, preprocess = open_clip.create_model_and_transforms(
            s.clip_model, pretrained=s.clip_pretrained
        )
        model.eval()
        model.to("cpu")

        mean, std = _extract_normalization(preprocess)
        image_size = _extract_image_size(preprocess, model)
        embed_dim = _extract_clip_embed_dim(model)

        import numpy as np

        encoder = ImageEncoder(
            model=model,
            # Shaped (1,1,3) so it broadcasts over an HxWx3 OpenCV array.
            mean=np.asarray(mean, dtype=np.float32).reshape(1, 1, 3),
            std=np.asarray(std, dtype=np.float32).reshape(1, 1, 3),
            image_size=image_size,
            embed_dim=embed_dim,
            name=self.model_name("image"),
        )
        LOGGER.info(
            "CLIP ready: %s image_size=%d dim=%s mean=%s std=%s",
            encoder.name,
            encoder.image_size,
            encoder.embed_dim,
            mean,
            std,
        )
        return encoder

    def _load_transcribe(self) -> Any:
        from faster_whisper import WhisperModel

        s = self._settings
        kwargs: Dict[str, Any] = {
            "device": s.whisper_device,
            "compute_type": s.whisper_compute_type,
            "cpu_threads": max(1, int(s.omp_num_threads)),
            "num_workers": 1,
        }
        download_root = s.hf_cache_subdir("faster-whisper")
        if download_root:
            kwargs["download_root"] = download_root

        model = WhisperModel(s.whisper_model, **kwargs)
        LOGGER.info(
            "faster-whisper ready: model=%s compute_type=%s cpu_threads=%s",
            s.whisper_model,
            s.whisper_compute_type,
            kwargs["cpu_threads"],
        )
        return model

    def _load_classify(self) -> Any:
        self._configure_torch()
        from transformers import pipeline

        s = self._settings
        classifier = pipeline(
            "zero-shot-classification",
            model=s.zeroshot_model,
            device=-1,  # CPU
        )
        LOGGER.info("Zero-shot classifier ready: %s", s.zeroshot_model)
        return classifier

    _LOADERS: Dict[str, Callable[["ModelRegistry"], Any]] = {
        "embed": lambda self: self._load_embed(),
        "rerank": lambda self: self._load_rerank(),
        "image": lambda self: self._load_image(),
        "transcribe": lambda self: self._load_transcribe(),
        "classify": lambda self: self._load_classify(),
    }


# ----------------------------------------------------------------------
# helpers for introspecting open_clip's preprocessing transform
# ----------------------------------------------------------------------
def _iter_transforms(transform: Any) -> Iterator[Any]:
    """Walk a (possibly nested) torchvision Compose."""
    inner = getattr(transform, "transforms", None)
    if inner is None:
        yield transform
        return
    for item in inner:
        yield from _iter_transforms(item)


def _extract_normalization(preprocess: Any):
    """Pull (mean, std) out of the torchvision Normalize step, with fallback."""
    try:
        for step in _iter_transforms(preprocess):
            mean = getattr(step, "mean", None)
            std = getattr(step, "std", None)
            if mean is not None and std is not None and len(mean) == 3 and len(std) == 3:
                return tuple(float(v) for v in mean), tuple(float(v) for v in std)
    except Exception as exc:  # noqa: BLE001
        LOGGER.debug("Normalization introspection failed: %s", exc)
    LOGGER.info("Falling back to OpenAI CLIP mean/std constants")
    return OPENAI_CLIP_MEAN, OPENAI_CLIP_STD


def _extract_image_size(preprocess: Any, model: Any) -> int:
    """Find the crop size the weights expect (224 for ViT-B-32)."""
    try:
        for step in _iter_transforms(preprocess):
            if type(step).__name__ != "CenterCrop":
                continue
            size = getattr(step, "size", None)
            if isinstance(size, int):
                return int(size)
            if isinstance(size, (tuple, list)) and size:
                return int(size[0])
    except Exception as exc:  # noqa: BLE001
        LOGGER.debug("Crop-size introspection failed: %s", exc)

    visual = getattr(model, "visual", None)
    size = getattr(visual, "image_size", None)
    if isinstance(size, int):
        return int(size)
    if isinstance(size, (tuple, list)) and size:
        return int(size[0])
    return DEFAULT_CLIP_IMAGE_SIZE


def _extract_clip_embed_dim(model: Any) -> int:
    """Best-effort embedding width; the real value is taken from the output anyway."""
    visual = getattr(model, "visual", None)
    for attr in ("output_dim", "embed_dim"):
        value = getattr(visual, attr, None)
        if isinstance(value, int):
            return value
    projection = getattr(model, "text_projection", None)
    shape = getattr(projection, "shape", None)
    if shape is not None and len(shape) == 2:
        return int(shape[1])
    return 512


# ----------------------------------------------------------------------
# process-wide singleton
# ----------------------------------------------------------------------
_registry: Optional[ModelRegistry] = None
_registry_lock = threading.Lock()


def get_registry() -> ModelRegistry:
    """FastAPI dependency / global accessor for the registry singleton."""
    global _registry
    if _registry is None:
        with _registry_lock:
            if _registry is None:
                _registry = ModelRegistry(get_settings())
    return _registry


__all__ = [
    "ImageEncoder",
    "InferenceError",
    "ModelLoadError",
    "ModelRegistry",
    "get_registry",
    "timed",
]
