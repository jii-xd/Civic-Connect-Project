"""
POST /classify - zero-shot classification over the CONTRACT.md taxonomy.

The Node backend sends the enum strings straight from the contract
(ROAD_DAMAGE, WATER_SUPPLY, ...). Feeding SCREAMING_SNAKE_CASE tokens to an NLI
model hurts accuracy badly: the hypothesis becomes "This civic complaint is about
ROAD_DAMAGE.", which tokenizes into fragments the model never saw in training.

So we translate each enum into a natural-language phrase, classify on the phrases,
then map the scores back onto the exact enum strings the caller sent. Callers get
their own vocabulary back and never have to know about this rewriting.
"""

from __future__ import annotations

import logging
import time
from typing import Dict, List, Tuple

from fastapi import APIRouter, HTTPException, status
from starlette.concurrency import run_in_threadpool

from app.config import get_settings
from app.model_registry import ModelLoadError, get_registry
from app.schemas import ClassifyLabel, ClassifyRequest, ClassifyResponse, ErrorResponse

LOGGER = logging.getLogger("civicconnect.ml.classify")

router = APIRouter(tags=["ml"])


# Curated phrasings for the contract's categories and the trickier subcategories.
# Anything not listed here falls back to the generic underscore->space rule, so
# new taxonomy entries keep working without a code change.
PHRASE_OVERRIDES: Dict[str, str] = {
    # --- categories (CONTRACT.md section 2) ---
    "ROAD_DAMAGE": "damaged road surface, potholes or broken footpath",
    "GARBAGE": "garbage, uncollected waste or overflowing bins",
    "DRAINAGE": "storm water drainage, blocked drains or waterlogging",
    "SEWAGE": "sewage overflow or blocked sewer line",
    "WATER_SUPPLY": "drinking water supply, leaks or contaminated water",
    "STREETLIGHT": "street light not working or damaged light pole",
    "ELECTRICITY": "electricity supply, power outage or hanging electrical wires",
    "TRAFFIC": "traffic signals, signage, illegal parking or road obstruction",
    "PUBLIC_INFRASTRUCTURE": "damaged public infrastructure such as bus shelters, parks, "
    "public toilets or bridges",
    "POLLUTION": "air, water or noise pollution and industrial waste",
    "PUBLIC_TRANSPORT": "public transport services such as buses, metro or trains",
    "FOOD_SAFETY": "food safety, unhygienic food stalls or adulterated food",
    "OTHER": "some other civic issue not covered by the listed categories",
    # --- subcategories that need disambiguation ---
    "POTHOLE": "a pothole in the road",
    "CRACKED_ROAD": "a cracked road surface",
    "DAMAGED_FOOTPATH": "a damaged footpath or pavement",
    "ROAD_SUBSIDENCE": "the road surface sinking or caving in",
    "MISSING_MANHOLE_COVER": "a missing manhole cover",
    "OVERFLOWING_BIN": "an overflowing garbage bin",
    "UNCOLLECTED_GARBAGE": "garbage that has not been collected",
    "ILLEGAL_DUMPING": "illegal dumping of waste",
    "DEAD_ANIMAL": "a dead animal that needs removal",
    "BLOCKED_STORMWATER_DRAIN": "a blocked storm water drain",
    "WATERLOGGING": "water logging or flooding on the street",
    "BROKEN_DRAIN_COVER": "a broken drain cover",
    "SEWAGE_OVERFLOW": "sewage overflowing onto the street",
    "SEWAGE_LEAK": "a sewage leak",
    "BLOCKED_SEWER_LINE": "a blocked sewer line",
    "NO_WATER_SUPPLY": "no drinking water supply",
    "WATER_LEAK": "a water pipe leak",
    "CONTAMINATED_WATER": "contaminated or dirty drinking water",
    "BURST_PIPELINE": "a burst water pipeline",
    "LIGHT_NOT_WORKING": "a street light that is not working",
    "LIGHT_ALWAYS_ON": "a street light that stays on during the day",
    "DAMAGED_LIGHT_POLE": "a damaged street light pole",
    "POWER_OUTAGE": "an electricity power outage",
    "HANGING_WIRE": "a dangerous hanging electrical wire",
    "TRANSFORMER_ISSUE": "a problem with an electrical transformer",
    "ELECTRIC_POLE_DAMAGE": "a damaged electric pole",
    "SIGNAL_NOT_WORKING": "a traffic signal that is not working",
    "MISSING_SIGNAGE": "missing road signage",
    "ILLEGAL_PARKING": "illegally parked vehicles",
    "ROAD_OBSTRUCTION": "an obstruction blocking the road",
    "DAMAGED_BUS_SHELTER": "a damaged bus shelter",
    "DAMAGED_PARK": "a damaged public park",
    "BROKEN_PUBLIC_TOILET": "a broken public toilet",
    "DAMAGED_BRIDGE": "a damaged bridge",
    "AIR_POLLUTION": "air pollution or smoke",
    "WATER_POLLUTION": "polluted lake, river or waterbody",
    "NOISE_POLLUTION": "excessive noise",
    "INDUSTRIAL_WASTE": "industrial waste being discharged",
    "BUS_ISSUE": "a problem with a city bus service",
    "METRO_ISSUE": "a problem with the metro rail service",
    "RAILWAY_ISSUE": "a problem with the railway service",
    "UNHYGIENIC_FOOD_STALL": "an unhygienic food stall or restaurant",
    "ADULTERATION": "adulterated or unsafe food",
}


def to_hypothesis_phrase(label: str) -> str:
    """ROAD_DAMAGE -> 'damaged road surface, potholes or broken footpath'."""
    key = label.strip()
    override = PHRASE_OVERRIDES.get(key.upper())
    if override:
        return override
    # Generic rule: split on underscores/hyphens and lowercase, but leave labels
    # that already read like natural language untouched.
    generic = key.replace("_", " ").replace("-", " ").strip().lower()
    generic = " ".join(generic.split())
    return generic or key


def _validate(payload: ClassifyRequest) -> Tuple[str, List[str]]:
    settings = get_settings()

    text = (payload.text or "").strip()
    if not text:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="'text' must be a non-empty string.",
        )
    text = text[: settings.max_text_chars]

    categories = payload.categories or []
    if not isinstance(categories, list) or len(categories) == 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="'categories' must be a non-empty array of candidate labels.",
        )
    if len(categories) > settings.max_categories:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                f"Too many categories: {len(categories)}. Maximum is "
                f"{settings.max_categories} (zero-shot cost grows linearly with labels)."
            ),
        )

    cleaned: List[str] = []
    seen = set()
    for index, raw in enumerate(categories):
        if not isinstance(raw, str):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"categories[{index}] must be a string, got {type(raw).__name__}.",
            )
        value = raw.strip()
        if not value:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"categories[{index}] is empty.",
            )
        if value in seen:
            continue  # tolerate duplicates from the caller
        seen.add(value)
        cleaned.append(value)
    return text, cleaned


def _classify(text: str, phrases: List[str]) -> Dict[str, float]:
    """Blocking zero-shot pass -> {phrase: score}."""
    registry = get_registry()
    classifier = registry.get("classify")  # may raise ModelLoadError
    settings = registry.settings

    # transformers pipelines are not documented as thread-safe; serialize.
    with registry.inference_lock("classify"):
        result = classifier(
            text,
            candidate_labels=phrases,
            hypothesis_template=settings.zeroshot_hypothesis_template,
            multi_label=settings.zeroshot_multi_label,
        )

    # A single string input yields a dict; a list would yield a list of dicts.
    if isinstance(result, list):
        result = result[0]

    labels = result.get("labels") or []
    scores = result.get("scores") or []
    return {str(label): float(score) for label, score in zip(labels, scores)}


@router.post(
    "/classify",
    response_model=ClassifyResponse,
    responses={
        400: {"model": ErrorResponse, "description": "Invalid input"},
        503: {"model": ErrorResponse, "description": "Model unavailable - caller should fall back"},
    },
    summary="Zero-shot classify a complaint into caller-supplied categories",
)
async def classify(payload: ClassifyRequest) -> ClassifyResponse:
    text, categories = _validate(payload)
    registry = get_registry()
    model_name = registry.model_name("classify")

    # enum -> phrase, and phrase -> every enum that produced it (collisions are
    # possible when a caller passes both a category and a same-worded subcategory).
    phrase_by_label: Dict[str, str] = {label: to_hypothesis_phrase(label) for label in categories}
    labels_by_phrase: Dict[str, List[str]] = {}
    for label, phrase in phrase_by_label.items():
        labels_by_phrase.setdefault(phrase, []).append(label)
    phrases = list(labels_by_phrase.keys())

    started = time.perf_counter()
    try:
        scores_by_phrase = await run_in_threadpool(_classify, text, phrases)
    except ModelLoadError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
    except HTTPException:
        raise
    except Exception as exc:  # noqa: BLE001
        LOGGER.exception("Zero-shot classification failed")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Classification failed: {type(exc).__name__}: {exc}",
        ) from exc

    # Map back onto the caller's exact label strings.
    labels: List[ClassifyLabel] = []
    for phrase, score in scores_by_phrase.items():
        for original in labels_by_phrase.get(phrase, []):
            labels.append(ClassifyLabel(label=original, score=float(score)))

    # Any phrase the model failed to return (shouldn't happen) scores 0 so the
    # response always covers every requested category.
    returned = {item.label for item in labels}
    for label in categories:
        if label not in returned:
            labels.append(ClassifyLabel(label=label, score=0.0))

    labels.sort(key=lambda item: item.score, reverse=True)

    elapsed_ms = (time.perf_counter() - started) * 1000.0
    top = labels[0] if labels else None
    LOGGER.info(
        "classify: %d label(s), %d chars in %.1f ms -> top=%s (%.4f)",
        len(categories),
        len(text),
        elapsed_ms,
        top.label if top else "-",
        top.score if top else 0.0,
    )

    return ClassifyResponse(labels=labels, model=model_name)
