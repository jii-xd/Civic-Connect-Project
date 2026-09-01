"""FastAPI routers, one per CONTRACT.md section 6 endpoint."""

from app.routers import classify, embed, image, rerank, transcribe

__all__ = ["classify", "embed", "image", "rerank", "transcribe"]
