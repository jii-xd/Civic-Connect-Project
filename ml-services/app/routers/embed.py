"""POST /embed - dense text embeddings via sentence-transformers."""

from __future__ import annotations

import logging
import time
from typing import List

import numpy as np
from fastapi import APIRouter, HTTPException, status
from starlette.concurrency import run_in_threadpool

from app.config import get_settings
from app.model_registry import ModelLoadError, get_registry
from app.schemas import EmbedRequest, EmbedResponse, ErrorResponse

LOGGER = logging.getLogger("civicconnect.ml.embed")

router = APIRouter(tags=["ml"])


def _validate_texts(texts: List[str]) -> List[str]:
    """Reject empty batches / oversized batches; strip and truncate each item."""
    settings = get_settings()

    if not isinstance(texts, list) or len(texts) == 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="'texts' must be a non-empty array of strings.",
        )
    if len(texts) > settings.max_texts:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                f"Too many texts: {len(texts)}. Maximum batch size is "
                f"{settings.max_texts}; split the batch and retry."
            ),
        )

    cleaned: List[str] = []
    for index, raw in enumerate(texts):
        if not isinstance(raw, str):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"texts[{index}] must be a string, got {type(raw).__name__}.",
            )
        value = raw.strip()
        if not value:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"texts[{index}] is empty; every text must contain content.",
            )
        cleaned.append(value[: settings.max_text_chars])
    return cleaned


def _encode(texts: List[str]) -> np.ndarray:
    registry = get_registry()
    model = registry.get("embed")  # may raise ModelLoadError
    vectors = model.encode(
        texts,
        batch_size=registry.settings.embed_batch_size,
        convert_to_numpy=True,
        normalize_embeddings=True,  # unit vectors -> dot product == cosine similarity
        show_progress_bar=False,
    )
    return np.asarray(vectors, dtype=np.float32)


@router.post(
    "/embed",
    response_model=EmbedResponse,
    responses={
        400: {"model": ErrorResponse, "description": "Invalid input"},
        503: {"model": ErrorResponse, "description": "Model unavailable - caller should fall back"},
    },
    summary="Embed one or more texts into normalized dense vectors",
)
async def embed(payload: EmbedRequest) -> EmbedResponse:
    texts = _validate_texts(payload.texts)
    registry = get_registry()
    model_name = registry.model_name("embed")

    started = time.perf_counter()
    try:
        # sentence-transformers is blocking CPU work -> keep the event loop free.
        vectors = await run_in_threadpool(_encode, texts)
    except ModelLoadError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
    except HTTPException:
        raise
    except Exception as exc:  # noqa: BLE001
        LOGGER.exception("Embedding inference failed")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Embedding failed: {type(exc).__name__}: {exc}",
        ) from exc

    if vectors.ndim == 1:  # defensive: single input collapsed to 1-D
        vectors = vectors.reshape(1, -1)

    if not np.all(np.isfinite(vectors)):
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Embedding produced non-finite values; refusing to return corrupt vectors.",
        )

    elapsed_ms = (time.perf_counter() - started) * 1000.0
    dim = int(vectors.shape[1])
    LOGGER.info(
        "embed: %d text(s) -> dim=%d in %.1f ms (%.1f ms/text)",
        len(texts),
        dim,
        elapsed_ms,
        elapsed_ms / max(1, len(texts)),
    )

    # .tolist() yields plain Python floats, which json-serialize cleanly.
    return EmbedResponse(embeddings=vectors.tolist(), dim=dim, model=model_name)
