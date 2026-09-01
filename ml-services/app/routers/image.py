"""
POST /image-embed - CLIP image embeddings with OpenCV preprocessing.

Accepts either:
  * multipart/form-data with a `file` part (the Node backend's upload path), or
  * application/json  {"imageUrl": "http://..."} (re-embedding stored images).

Preprocessing is done explicitly with OpenCV so the pipeline is identical whether
the bytes came from an upload or a URL, and so we never depend on PIL's decoder:
  decode -> BGR->RGB -> resize shorter side to 224 (aspect preserved, bicubic)
  -> center crop 224x224 -> /255 -> CLIP mean/std normalization -> CHW tensor.
The returned embedding is L2-normalized, so cosine similarity is a plain dot
product (that is what the duplicate engine's `image` component expects).
"""

from __future__ import annotations

import logging
import time
from typing import Optional, Tuple
from urllib.parse import urlparse

import cv2
import numpy as np
import requests
from fastapi import APIRouter, File, Form, HTTPException, Request, UploadFile, status
from starlette.concurrency import run_in_threadpool

from app.config import get_settings
from app.model_registry import ImageEncoder, ModelLoadError, get_registry
from app.schemas import ErrorResponse, ImageEmbedRequest, ImageEmbedResponse

LOGGER = logging.getLogger("civicconnect.ml.image")

router = APIRouter(tags=["ml"])

_ALLOWED_SCHEMES = ("http", "https")
_UPLOAD_CHUNK = 256 * 1024


# ----------------------------------------------------------------------
# byte acquisition
# ----------------------------------------------------------------------
async def _read_upload(file: UploadFile, max_bytes: int) -> bytes:
    """Read an upload in chunks, enforcing the size cap as we go."""
    buffer = bytearray()
    while True:
        chunk = await file.read(_UPLOAD_CHUNK)
        if not chunk:
            break
        buffer.extend(chunk)
        if len(buffer) > max_bytes:
            raise HTTPException(
                status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                detail=(
                    f"Image exceeds the {get_settings().max_image_mb} MB limit. "
                    "Resize before sending."
                ),
            )
    return bytes(buffer)


def _fetch_image_url(image_url: str, max_bytes: int) -> bytes:
    """Download an image with a timeout and a hard size cap (blocking)."""
    parsed = urlparse(image_url)
    if parsed.scheme not in _ALLOWED_SCHEMES or not parsed.netloc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"'imageUrl' must be an absolute http(s) URL, got {image_url!r}.",
        )

    settings = get_settings()
    try:
        response = requests.get(
            image_url,
            timeout=settings.image_fetch_timeout_sec,
            stream=True,
            headers={"User-Agent": "CivicConnectAI-ML/1.0"},
        )
    except requests.RequestException as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Could not fetch imageUrl: {type(exc).__name__}: {exc}",
        ) from exc

    with response:
        if response.status_code >= 400:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"imageUrl returned HTTP {response.status_code}.",
            )

        declared = response.headers.get("Content-Length")
        if declared and declared.isdigit() and int(declared) > max_bytes:
            raise HTTPException(
                status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                detail=f"Remote image is {declared} bytes; limit is {max_bytes}.",
            )

        buffer = bytearray()
        for chunk in response.iter_content(chunk_size=_UPLOAD_CHUNK):
            if not chunk:
                continue
            buffer.extend(chunk)
            if len(buffer) > max_bytes:
                raise HTTPException(
                    status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                    detail=f"Remote image exceeds the {settings.max_image_mb} MB limit.",
                )

    if not buffer:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="imageUrl returned an empty body."
        )
    return bytes(buffer)


# ----------------------------------------------------------------------
# OpenCV preprocessing
# ----------------------------------------------------------------------
def preprocess_image(raw: bytes, encoder: ImageEncoder) -> np.ndarray:
    """bytes -> normalized (1, 3, S, S) float32 array ready for CLIP."""
    if not raw:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="Image payload was empty."
        )

    # 1. decode (OpenCV gives BGR, drops any alpha channel, honours EXIF rotation)
    encoded = np.frombuffer(raw, dtype=np.uint8)
    bgr = cv2.imdecode(encoded, cv2.IMREAD_COLOR)
    if bgr is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Could not decode image. Supported: JPEG, PNG, WEBP, BMP, TIFF.",
        )

    # 2. BGR -> RGB (CLIP was trained on RGB; skipping this silently degrades scores)
    rgb = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)

    size = int(encoder.image_size)
    height, width = rgb.shape[:2]
    if height < 1 or width < 1:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="Decoded image has zero dimensions."
        )

    # 3. resize so the SHORTER side == size, preserving aspect ratio
    scale = size / float(min(height, width))
    new_w = max(size, int(round(width * scale)))
    new_h = max(size, int(round(height * scale)))
    interpolation = cv2.INTER_AREA if scale < 1.0 else cv2.INTER_CUBIC
    resized = cv2.resize(rgb, (new_w, new_h), interpolation=interpolation)

    # 4. center crop size x size
    top = max(0, (new_h - size) // 2)
    left = max(0, (new_w - size) // 2)
    crop = resized[top : top + size, left : left + size]
    if crop.shape[0] != size or crop.shape[1] != size:
        # Pathological rounding; pad with edge replication instead of failing.
        crop = cv2.copyMakeBorder(
            crop,
            0,
            max(0, size - crop.shape[0]),
            0,
            max(0, size - crop.shape[1]),
            cv2.BORDER_REPLICATE,
        )[:size, :size]

    # 5. CLIP's own normalization: scale to [0,1] then (x - mean) / std
    tensor = crop.astype(np.float32) / 255.0
    tensor = (tensor - encoder.mean) / encoder.std

    # 6. HWC -> NCHW
    tensor = np.transpose(tensor, (2, 0, 1))[np.newaxis, ...]
    return np.ascontiguousarray(tensor, dtype=np.float32)


def _embed_bytes(raw: bytes) -> Tuple[np.ndarray, str]:
    """Full blocking path: load model (if needed), preprocess, encode, normalize."""
    import torch

    registry = get_registry()
    encoder: ImageEncoder = registry.get("image")  # may raise ModelLoadError

    batch = preprocess_image(raw, encoder)
    with torch.inference_mode():
        features = encoder.model.encode_image(torch.from_numpy(batch))
        # L2-normalize so downstream cosine similarity == dot product.
        features = features / features.norm(dim=-1, keepdim=True).clamp_min(1e-12)
        vector = features.detach().cpu().numpy().astype(np.float32)[0]
    return vector, encoder.name


# ----------------------------------------------------------------------
# endpoint
# ----------------------------------------------------------------------
@router.post(
    "/image-embed",
    response_model=ImageEmbedResponse,
    responses={
        400: {"model": ErrorResponse, "description": "Invalid or undecodable image"},
        413: {"model": ErrorResponse, "description": "Image too large"},
        503: {"model": ErrorResponse, "description": "Model unavailable - caller should fall back"},
    },
    summary="Embed an image with CLIP (multipart upload or imageUrl)",
)
async def image_embed(
    request: Request,
    file: Optional[UploadFile] = File(default=None, description="Image file (multipart)"),
    image_url: Optional[str] = Form(default=None, alias="imageUrl"),
) -> ImageEmbedResponse:
    settings = get_settings()
    max_bytes = settings.max_image_bytes

    raw: Optional[bytes] = None
    source = ""

    if file is not None:
        # An empty file part (some clients always send one) is treated as absent.
        candidate_bytes = await _read_upload(file, max_bytes)
        if candidate_bytes:
            raw = candidate_bytes
            source = f"upload:{file.filename or 'unnamed'}"

    if raw is None:
        # No usable file part. Look for imageUrl in the form, then in a JSON body.
        # Starlette returns an empty FormData for application/json without
        # consuming the stream, so request.json() below is still readable.
        url = (image_url or "").strip()
        if not url:
            try:
                body = await request.json()
            except Exception:  # noqa: BLE001 - not JSON / empty body
                body = None
            if isinstance(body, dict):
                candidate = body.get("imageUrl") or body.get("image_url") or body.get("url")
                if isinstance(candidate, str) and candidate.strip():
                    # Run it through the documented schema so JSON callers get the
                    # same validation as everything else.
                    url = ImageEmbedRequest(imageUrl=candidate.strip()).image_url

        if not url:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=(
                    "Provide either a multipart 'file' part or a JSON body "
                    '{"imageUrl": "http://..."}.'
                ),
            )
        raw = await run_in_threadpool(_fetch_image_url, url, max_bytes)
        source = f"url:{url}"

    started = time.perf_counter()
    try:
        vector, model_name = await run_in_threadpool(_embed_bytes, raw)
    except ModelLoadError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
    except HTTPException:
        raise
    except Exception as exc:  # noqa: BLE001
        LOGGER.exception("Image embedding failed")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Image embedding failed: {type(exc).__name__}: {exc}",
        ) from exc

    if not np.all(np.isfinite(vector)):
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Image embedding produced non-finite values.",
        )

    elapsed_ms = (time.perf_counter() - started) * 1000.0
    dim = int(vector.shape[0])
    LOGGER.info(
        "image-embed: %s (%d bytes) -> dim=%d in %.1f ms", source, len(raw), dim, elapsed_ms
    )

    return ImageEmbedResponse(embedding=[float(v) for v in vector], dim=dim, model=model_name)
