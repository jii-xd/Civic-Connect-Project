"""
POST /transcribe - speech-to-text with OpenAI Whisper via HuggingFace transformers.

Decodes uploaded audio (wav, webm, ogg, mp3, m4a, ...) to 16 kHz mono float32 PCM
using ffmpeg, runs the cached Whisper ASR pipeline, and cleans up the temp file
in a `finally` block.
"""

from __future__ import annotations

import logging
import os
import subprocess
import tempfile
import time
from typing import Optional, Tuple

import numpy as np
from fastapi import APIRouter, File, Form, HTTPException, UploadFile, status
from starlette.concurrency import run_in_threadpool

from app.config import get_settings
from app.model_registry import ModelLoadError, get_registry
from app.schemas import ErrorResponse, TranscribeResponse

LOGGER = logging.getLogger("civicconnect.ml.transcribe")

router = APIRouter(tags=["ml"])

_CHUNK = 1024 * 1024
_KNOWN_SUFFIXES = (
    ".wav", ".mp3", ".m4a", ".mp4", ".aac", ".ogg", ".oga",
    ".opus", ".webm", ".flac", ".amr", ".3gp", ".wma",
)


def _suffix_for(filename: Optional[str]) -> str:
    """Preserve the container extension so ffmpeg picks the right demuxer."""
    if not filename:
        return ".bin"
    _, ext = os.path.splitext(filename)
    ext = ext.lower()
    return ext if ext in _KNOWN_SUFFIXES else ".bin"


async def _spool_to_tempfile(file: UploadFile, max_bytes: int) -> Tuple[str, int]:
    """Write the upload to a temp file, enforcing the size cap. Returns (path, bytes)."""
    suffix = _suffix_for(file.filename)
    handle = tempfile.NamedTemporaryFile(prefix="cc-audio-", suffix=suffix, delete=False)
    path = handle.name
    total = 0
    try:
        while True:
            chunk = await file.read(_CHUNK)
            if not chunk:
                break
            total += len(chunk)
            if total > max_bytes:
                raise HTTPException(
                    status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                    detail=(
                        f"Audio exceeds the {get_settings().max_audio_mb} MB limit. "
                        "Trim or re-encode before sending."
                    ),
                )
            handle.write(chunk)
    except Exception:
        handle.close()
        _safe_unlink(path)
        raise
    handle.close()
    return path, total


def _safe_unlink(path: Optional[str]) -> None:
    if not path:
        return
    try:
        os.remove(path)
    except FileNotFoundError:
        pass
    except OSError as exc:  # pragma: no cover - permissions / windows locks
        LOGGER.warning("Could not delete temp file %s: %s", path, exc)


_SAMPLE_RATE = 16000


def _decode_audio_ffmpeg(path: str) -> Tuple[np.ndarray, float]:
    """Decode any audio container into 16 kHz mono float32 samples via ffmpeg."""
    cmd = [
        "ffmpeg",
        "-nostdin",
        "-threads",
        "0",
        "-i",
        path,
        "-f",
        "f32le",
        "-ac",
        "1",
        "-acodec",
        "pcm_f32le",
        "-ar",
        str(_SAMPLE_RATE),
        "-",
    ]
    try:
        proc = subprocess.run(cmd, capture_output=True, check=True)
    except FileNotFoundError as exc:
        raise RuntimeError("ffmpeg binary is not installed or not on PATH") from exc
    except subprocess.CalledProcessError as exc:
        stderr = (exc.stderr or b"").decode("utf-8", errors="ignore").strip()
        raise ValueError(f"Could not decode audio: {stderr[-300:] or 'invalid media'}") from exc

    audio = np.frombuffer(proc.stdout, dtype=np.float32)
    duration = float(len(audio)) / float(_SAMPLE_RATE)
    return audio, duration


def _run_transcription(path: str, language: Optional[str]) -> Tuple[str, str, float]:
    """Blocking transcription. Returns (text, language, duration_sec)."""
    audio, duration = _decode_audio_ffmpeg(path)
    if len(audio) == 0:
        return "", language or "unknown", 0.0

    registry = get_registry()
    asr = registry.get("transcribe")  # may raise ModelLoadError

    generate_kwargs = {"task": "transcribe"}
    if language:
        generate_kwargs["language"] = language

    # transformers pipelines are not documented as thread-safe; serialize calls.
    with registry.inference_lock("transcribe"):
        result = asr(
            {"raw": audio, "sampling_rate": _SAMPLE_RATE},
            generate_kwargs=generate_kwargs,
        )

    text = (result.get("text") if isinstance(result, dict) else str(result)).strip()
    detected = language or "auto"
    return text, detected, duration


@router.post(
    "/transcribe",
    response_model=TranscribeResponse,
    responses={
        400: {"model": ErrorResponse, "description": "Missing or empty audio file"},
        413: {"model": ErrorResponse, "description": "Audio too large"},
        503: {"model": ErrorResponse, "description": "Model unavailable - caller should fall back"},
    },
    summary="Transcribe an audio file to text",
)
async def transcribe(
    file: Optional[UploadFile] = File(default=None, description="Audio file (multipart)"),
    language: Optional[str] = Form(
        default=None,
        description="Optional ISO code (e.g. 'ta', 'en') to skip auto-detection.",
    ),
) -> TranscribeResponse:
    if file is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="A multipart 'file' part containing audio is required.",
        )

    settings = get_settings()
    forced_language = (language or "").strip() or None

    temp_path: Optional[str] = None
    try:
        temp_path, size_bytes = await _spool_to_tempfile(file, settings.max_audio_bytes)
        if size_bytes == 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Uploaded audio file is empty (0 bytes).",
            )

        registry = get_registry()
        model_name = registry.model_name("transcribe")

        started = time.perf_counter()
        try:
            text, detected_language, duration_sec = await run_in_threadpool(
                _run_transcription, temp_path, forced_language
            )
        except ValueError as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=str(exc),
            ) from exc
        except ModelLoadError as exc:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)
            ) from exc
        except HTTPException:
            raise
        except Exception as exc:  # noqa: BLE001
            LOGGER.exception("Transcription failed")
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail=f"Transcription failed: {type(exc).__name__}: {exc}",
            ) from exc

        elapsed_ms = (time.perf_counter() - started) * 1000.0
        realtime_factor = (elapsed_ms / 1000.0) / duration_sec if duration_sec > 0 else 0.0
        LOGGER.info(
            "transcribe: %s (%d bytes) audio=%.2fs lang=%s chars=%d in %.1f ms (RTF %.2fx)",
            file.filename or "unnamed",
            size_bytes,
            duration_sec,
            detected_language,
            len(text),
            elapsed_ms,
            realtime_factor,
        )

        return TranscribeResponse(
            text=text,
            language=detected_language,
            duration_sec=round(duration_sec, 3),
            model=model_name,
        )
    finally:
        # Always clean up, success or failure.
        _safe_unlink(temp_path)
        try:
            await file.close()
        except Exception:  # noqa: BLE001
            pass
