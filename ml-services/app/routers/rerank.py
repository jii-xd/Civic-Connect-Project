"""
POST /rerank - cross-encoder reranking, normalized to [0,1].

Why the manual forward pass:
`cross-encoder/ms-marco-MiniLM-L-6-v2` has num_labels == 1 and produces a raw
logit roughly in [-11, +11]. sentence-transformers' `CrossEncoder.predict()`
silently applies Sigmoid for single-label models in some versions and Identity in
others, and the attribute that controls it was renamed between major versions.
Running the tokenizer + model ourselves gives us deterministic raw logits on every
version, and we apply a numerically-stable numpy sigmoid so the contract's
"score normalized to [0,1]" always holds.
"""

from __future__ import annotations

import logging
import time
from typing import List, Tuple

import numpy as np
from fastapi import APIRouter, HTTPException, status
from starlette.concurrency import run_in_threadpool

from app.config import get_settings
from app.model_registry import ModelLoadError, get_registry
from app.schemas import ErrorResponse, RerankRequest, RerankResponse

LOGGER = logging.getLogger("civicconnect.ml.rerank")

router = APIRouter(tags=["ml"])


def sigmoid(x: np.ndarray) -> np.ndarray:
    """Numerically stable logistic function (no overflow for large |x|)."""
    x = np.asarray(x, dtype=np.float64)
    out = np.empty_like(x)
    positive = x >= 0
    out[positive] = 1.0 / (1.0 + np.exp(-x[positive]))
    exp_x = np.exp(x[~positive])
    out[~positive] = exp_x / (1.0 + exp_x)
    return out


def softmax(x: np.ndarray, axis: int = -1) -> np.ndarray:
    """Stable softmax, used when the reranker has more than one output label."""
    x = np.asarray(x, dtype=np.float64)
    shifted = x - np.max(x, axis=axis, keepdims=True)
    exp_x = np.exp(shifted)
    return exp_x / np.sum(exp_x, axis=axis, keepdims=True)


def _validate(payload: RerankRequest) -> List[str]:
    settings = get_settings()

    query = (payload.query or "").strip()
    if not query:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="'query' must be a non-empty string.",
        )

    documents = payload.documents or []
    if not isinstance(documents, list):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="'documents' must be an array of strings.",
        )
    if len(documents) > settings.max_documents:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                f"Too many documents: {len(documents)}. Maximum is "
                f"{settings.max_documents}; rerank only your top-K candidates."
            ),
        )

    cleaned: List[str] = []
    for index, raw in enumerate(documents):
        if not isinstance(raw, str):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"documents[{index}] must be a string, got {type(raw).__name__}.",
            )
        # An empty candidate is scored rather than rejected: a blank document is
        # simply maximally irrelevant, and rejecting would break batch callers.
        cleaned.append(raw.strip()[: settings.max_text_chars])
    return cleaned


def _raw_logits(query: str, documents: List[str]) -> Tuple[np.ndarray, bool]:
    """Tokenize + forward pass.

    Returns (scores, already_normalized). `already_normalized` is True when the
    values are probabilities in [0,1] and the caller must NOT apply sigmoid again;
    it is False for raw logits. Deciding this here (instead of sniffing the value
    range) keeps single-document batches correct - a lone logit of 0.4 is not a
    probability even though it looks like one.
    """
    registry = get_registry()
    cross_encoder = registry.get("rerank")  # may raise ModelLoadError
    settings = registry.settings

    tokenizer = getattr(cross_encoder, "tokenizer", None)
    torch_model = getattr(cross_encoder, "model", None)

    if tokenizer is None or torch_model is None:
        # Extremely unlikely; fall back to the library's own predict().
        return _predict_fallback(cross_encoder, query, documents)

    # Imported here (not at module top) so the fallback path above stays usable
    # even if torch is unimportable for some reason.
    import torch

    batch_size = max(1, int(settings.rerank_batch_size))
    chunks: List[np.ndarray] = []
    already_normalized = False

    with torch.inference_mode():
        for start in range(0, len(documents), batch_size):
            batch = documents[start : start + batch_size]
            features = tokenizer(
                [query] * len(batch),
                batch,
                padding=True,
                truncation="longest_first",
                max_length=settings.rerank_max_length,
                return_tensors="pt",
            )
            logits = torch_model(**features).logits
            array = logits.detach().cpu().numpy()
            if array.ndim == 1:
                chunks.append(array.astype(np.float64))
            elif array.shape[-1] == 1:
                # The ms-marco case: one raw logit per pair, ~[-11, +11].
                chunks.append(array[:, 0].astype(np.float64))
            else:
                # Multi-label reranker: relevance == P(last class) via softmax,
                # which is already a probability.
                chunks.append(softmax(array, axis=-1)[:, -1])
                already_normalized = True

    scores = np.concatenate(chunks) if chunks else np.zeros(0, dtype=np.float64)
    return scores, already_normalized


def _predict_fallback(cross_encoder, query: str, documents: List[str]) -> Tuple[np.ndarray, bool]:
    """Library-level fallback when we cannot reach the tokenizer/model directly.

    Here we genuinely cannot know whether this sentence-transformers version
    pre-applied Sigmoid, so we fall back to a range heuristic.
    """
    LOGGER.warning("CrossEncoder internals unavailable - using .predict() fallback")
    pairs = [[query, doc] for doc in documents]
    scores = cross_encoder.predict(pairs, convert_to_numpy=True, show_progress_bar=False)
    array = np.asarray(scores, dtype=np.float64)
    if array.ndim > 1:
        if array.shape[-1] > 1:
            return softmax(array, axis=-1)[:, -1], True
        array = array[:, 0]
    looks_like_probability = bool(array.size and array.min() >= 0.0 and array.max() <= 1.0)
    return array, looks_like_probability


@router.post(
    "/rerank",
    response_model=RerankResponse,
    responses={
        400: {"model": ErrorResponse, "description": "Invalid input"},
        503: {"model": ErrorResponse, "description": "Model unavailable - caller should fall back"},
    },
    summary="Score candidate documents against a query with a cross-encoder",
)
async def rerank(payload: RerankRequest) -> RerankResponse:
    documents = _validate(payload)
    query = payload.query.strip()[: get_settings().max_text_chars]
    registry = get_registry()
    model_name = registry.model_name("rerank")

    # Empty candidate list is a legitimate no-op: return [] without loading a
    # 90MB model (matters for cold-start latency in the duplicate pipeline).
    if not documents:
        LOGGER.info("rerank: empty documents list -> []")
        return RerankResponse(scores=[], model=model_name)

    started = time.perf_counter()
    try:
        raw, already_normalized = await run_in_threadpool(_raw_logits, query, documents)
    except ModelLoadError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
    except HTTPException:
        raise
    except Exception as exc:  # noqa: BLE001
        LOGGER.exception("Rerank inference failed")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Rerank failed: {type(exc).__name__}: {exc}",
        ) from exc

    raw = np.asarray(raw, dtype=np.float64).reshape(-1)
    if raw.shape[0] != len(documents):
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=(
                f"Reranker returned {raw.shape[0]} scores for {len(documents)} documents; "
                "refusing to return misaligned results."
            ),
        )
    raw = np.nan_to_num(raw, nan=0.0, posinf=30.0, neginf=-30.0)

    # Raw logits -> sigmoid, which maps the model's roughly [-11, +11] range onto
    # [0, 1]. Values that are already probabilities pass through untouched.
    scores = raw if already_normalized else sigmoid(raw)
    scores = np.clip(scores, 0.0, 1.0)

    elapsed_ms = (time.perf_counter() - started) * 1000.0
    LOGGER.info(
        "rerank: %d document(s) in %.1f ms (%.1f ms/doc) logits[min=%.3f max=%.3f] "
        "scores[min=%.3f max=%.3f]",
        len(documents),
        elapsed_ms,
        elapsed_ms / len(documents),
        float(raw.min()),
        float(raw.max()),
        float(scores.min()),
        float(scores.max()),
    )

    return RerankResponse(scores=[float(s) for s in scores], model=model_name)
