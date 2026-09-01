"""
Pydantic request/response models.

Shapes are dictated by CONTRACT.md section 6 and must not drift:

  GET  /health        -> {status, loaded:{embed,rerank,image,transcribe,classify}}
  POST /embed         {texts:[str]}                -> {embeddings:[[float]], dim, model}
  POST /rerank        {query, documents:[str]}     -> {scores:[float], model}
  POST /image-embed   multipart file OR {imageUrl} -> {embedding:[float], dim, model}
  POST /transcribe    multipart file               -> {text, language, durationSec, model}
  POST /classify      {text, categories:[str]}     -> {labels:[{label,score}], model}

Field names that the contract spells in camelCase (imageUrl, durationSec) use
pydantic aliases; FastAPI serializes responses with `by_alias=True`, so the wire
format is camelCase while the Python code stays snake_case.
"""

from __future__ import annotations

from typing import Dict, List

from pydantic import BaseModel, ConfigDict, Field

# `model` is a legitimate field name for us; disable pydantic's namespace guard.
_BASE = ConfigDict(protected_namespaces=(), populate_by_name=True)


# --------------------------------------------------------------------------
# /health
# --------------------------------------------------------------------------
class HealthResponse(BaseModel):
    model_config = _BASE

    status: str = Field(examples=["ok"])
    loaded: Dict[str, bool] = Field(
        description="Which models are resident in memory right now. Reading this "
        "never triggers a load.",
        examples=[
            {
                "embed": True,
                "rerank": False,
                "image": False,
                "transcribe": False,
                "classify": False,
            }
        ],
    )


# --------------------------------------------------------------------------
# /embed
# --------------------------------------------------------------------------
class EmbedRequest(BaseModel):
    model_config = _BASE

    texts: List[str] = Field(
        ...,
        description="Texts to embed. Must be non-empty; capped by MAX_TEXTS (256).",
        examples=[["Huge pothole near Anna Nagar bus depot", "Streetlight not working"]],
    )


class EmbedResponse(BaseModel):
    model_config = _BASE

    embeddings: List[List[float]]
    dim: int
    model: str


# --------------------------------------------------------------------------
# /rerank
# --------------------------------------------------------------------------
class RerankRequest(BaseModel):
    model_config = _BASE

    query: str = Field(..., description="The query / reference complaint text.")
    documents: List[str] = Field(
        default_factory=list,
        description="Candidate documents. An empty list is valid and returns [].",
    )


class RerankResponse(BaseModel):
    model_config = _BASE

    scores: List[float] = Field(description="Relevance per document, normalized to [0,1].")
    model: str


# --------------------------------------------------------------------------
# /image-embed
# --------------------------------------------------------------------------
class ImageEmbedRequest(BaseModel):
    """JSON body variant. The multipart variant sends a `file` part instead."""

    model_config = _BASE

    image_url: str = Field(
        ...,
        alias="imageUrl",
        description="http(s) URL of the image to embed.",
        examples=["http://localhost:5000/uploads/complaint-123.jpg"],
    )


class ImageEmbedResponse(BaseModel):
    model_config = _BASE

    embedding: List[float]
    dim: int
    model: str


# --------------------------------------------------------------------------
# /transcribe
# --------------------------------------------------------------------------
class TranscribeResponse(BaseModel):
    model_config = _BASE

    text: str
    language: str
    duration_sec: float = Field(alias="durationSec")
    model: str


# --------------------------------------------------------------------------
# /classify
# --------------------------------------------------------------------------
class ClassifyRequest(BaseModel):
    model_config = _BASE

    text: str = Field(..., description="Complaint text (title + description works well).")
    categories: List[str] = Field(
        ...,
        description="Candidate labels, typically CONTRACT.md category enums such as "
        "ROAD_DAMAGE. Returned labels are the exact strings passed in here.",
        examples=[["ROAD_DAMAGE", "GARBAGE", "DRAINAGE", "STREETLIGHT", "OTHER"]],
    )


class ClassifyLabel(BaseModel):
    model_config = _BASE

    label: str
    score: float


class ClassifyResponse(BaseModel):
    model_config = _BASE

    labels: List[ClassifyLabel] = Field(description="Sorted by score, descending.")
    model: str


# --------------------------------------------------------------------------
# errors
# --------------------------------------------------------------------------
class ErrorResponse(BaseModel):
    """Every failure from this service looks like this."""

    model_config = _BASE

    detail: str


__all__ = [
    "HealthResponse",
    "EmbedRequest",
    "EmbedResponse",
    "RerankRequest",
    "RerankResponse",
    "ImageEmbedRequest",
    "ImageEmbedResponse",
    "TranscribeResponse",
    "ClassifyRequest",
    "ClassifyLabel",
    "ClassifyResponse",
    "ErrorResponse",
]
