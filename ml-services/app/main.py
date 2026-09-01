"""
CivicConnect AI - ML microservice (FastAPI).

Internal-only service implementing CONTRACT.md section 6. Every model is free,
open-source and CPU-viable; nothing here calls a paid API.

Boot behaviour: models are NOT loaded at import time. The app starts in a couple of
seconds even with an empty Hugging Face cache. Anything listed in PRELOAD is warmed
up on a background thread, so /health answers immediately and reports progress via
its `loaded` booleans.

Failure behaviour: the Node backend wraps every call in a timeout + circuit breaker
and falls back to rule-based classification / BM25 search. So we never crash the
process on a bad model or a bad input - we answer with a clean JSON error and stay
up. 4xx for caller mistakes, 503 for "model or inference is unavailable, go fall
back".
"""

from __future__ import annotations

# app.config must be imported before anything that pulls in torch: importing it
# applies OMP_NUM_THREADS / HF_HOME to os.environ (see that module's docstring).
from app.config import get_settings, setup_logging

settings = get_settings()
setup_logging(settings)

import logging  # noqa: E402
import threading  # noqa: E402
import time  # noqa: E402
from contextlib import asynccontextmanager  # noqa: E402

from fastapi import FastAPI, Request, status  # noqa: E402
from fastapi.exceptions import RequestValidationError  # noqa: E402
from fastapi.middleware.cors import CORSMiddleware  # noqa: E402
from fastapi.responses import JSONResponse  # noqa: E402
from starlette.exceptions import HTTPException as StarletteHTTPException  # noqa: E402

from app.model_registry import get_registry  # noqa: E402
from app.routers import classify, embed, image, rerank, transcribe  # noqa: E402
from app.schemas import HealthResponse  # noqa: E402

LOGGER = logging.getLogger("civicconnect.ml")


def _preload_in_background() -> None:
    """Warm up PRELOAD models without blocking the HTTP server from serving."""
    registry = get_registry()
    keys = registry.settings.preload_keys
    if not keys:
        LOGGER.info("PRELOAD empty - every model loads lazily on first request")
        return

    def worker() -> None:
        started = time.perf_counter()
        LOGGER.info("Background preload starting for: %s", sorted(keys))
        registry.preload()
        LOGGER.info(
            "Background preload done in %.1f s (loaded=%s)",
            time.perf_counter() - started,
            registry.loaded_map(),
        )

    thread = threading.Thread(target=worker, name="model-preload", daemon=True)
    thread.start()


@asynccontextmanager
async def lifespan(app: FastAPI):
    LOGGER.info(
        "%s v%s starting | embed=%s rerank=%s clip=%s/%s whisper=%s zeroshot=%s "
        "threads=%s hf_home=%s preload=%s",
        settings.service_name,
        settings.service_version,
        settings.embed_model,
        settings.rerank_model,
        settings.clip_model,
        settings.clip_pretrained,
        settings.whisper_model,
        settings.zeroshot_model,
        settings.omp_num_threads,
        settings.hf_home or "(default)",
        sorted(settings.preload_keys) or "(none)",
    )
    _preload_in_background()
    yield
    LOGGER.info("%s shutting down", settings.service_name)


app = FastAPI(
    title="CivicConnect AI - ML Service",
    version=settings.service_version,
    description=(
        "Open-source, self-hosted ML endpoints for CivicConnect AI: text embeddings, "
        "cross-encoder reranking, CLIP image embeddings, Whisper transcription and "
        "zero-shot classification. Implements CONTRACT.md section 6."
    ),
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


# --------------------------------------------------------------------------
# per-request timing log (requirement: log inference duration per request)
# --------------------------------------------------------------------------
@app.middleware("http")
async def log_requests(request: Request, call_next):
    started = time.perf_counter()
    try:
        response = await call_next(request)
    except Exception:
        elapsed_ms = (time.perf_counter() - started) * 1000.0
        LOGGER.exception(
            "%s %s -> unhandled error after %.1f ms",
            request.method,
            request.url.path,
            elapsed_ms,
        )
        raise
    elapsed_ms = (time.perf_counter() - started) * 1000.0
    response.headers["X-Process-Time-Ms"] = f"{elapsed_ms:.1f}"
    log = LOGGER.info if response.status_code < 500 else LOGGER.error
    log(
        "%s %s -> %d in %.1f ms",
        request.method,
        request.url.path,
        response.status_code,
        elapsed_ms,
    )
    return response


# --------------------------------------------------------------------------
# error handlers - every failure is {"detail": "..."} so Node can parse one shape
# --------------------------------------------------------------------------
@app.exception_handler(StarletteHTTPException)
async def http_exception_handler(request: Request, exc: StarletteHTTPException) -> JSONResponse:
    """Covers fastapi.HTTPException (a subclass) and Starlette's own 404/405."""
    detail = exc.detail if isinstance(exc.detail, str) else str(exc.detail)
    return JSONResponse(
        status_code=exc.status_code, content={"detail": detail}, headers=exc.headers
    )


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(
    request: Request, exc: RequestValidationError
) -> JSONResponse:
    """Flatten pydantic's error list into a single readable string (400, not 422)."""
    problems = []
    for error in exc.errors():
        location = ".".join(str(part) for part in error.get("loc", ()) if part != "body")
        problems.append(f"{location or 'body'}: {error.get('msg', 'invalid')}")
    detail = "Invalid request: " + "; ".join(problems[:8]) if problems else "Invalid request."
    LOGGER.warning("%s %s -> 400 %s", request.method, request.url.path, detail)
    return JSONResponse(status_code=status.HTTP_400_BAD_REQUEST, content={"detail": detail})


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    """Last line of defence: 503 so the backend's breaker trips and it falls back."""
    LOGGER.exception("Unhandled exception on %s %s", request.method, request.url.path)
    return JSONResponse(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        content={"detail": f"ML service error: {type(exc).__name__}: {exc}"},
    )


# --------------------------------------------------------------------------
# health
# --------------------------------------------------------------------------
@app.get(
    "/health",
    response_model=HealthResponse,
    tags=["meta"],
    summary="Liveness + which models are resident (never triggers a load)",
)
async def health() -> HealthResponse:
    registry = get_registry()
    loaded = registry.loaded_map()
    # Deliberately does not touch registry.get(): /health must stay instant and
    # must never pull a model into memory as a side effect.
    return HealthResponse(status="ok", loaded=loaded)


# --------------------------------------------------------------------------
# routers
# --------------------------------------------------------------------------
app.include_router(embed.router)
app.include_router(rerank.router)
app.include_router(image.router)
app.include_router(transcribe.router)
app.include_router(classify.router)


if __name__ == "__main__":  # pragma: no cover - convenience for `python -m app.main`
    import uvicorn

    uvicorn.run(
        "app.main:app",
        host=settings.host,
        port=settings.port,
        log_level=settings.log_level.lower(),
        workers=1,  # models live in-process; more workers = N copies of the RAM
    )
