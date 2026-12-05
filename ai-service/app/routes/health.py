"""Health and readiness endpoints for the AI microservice."""

from datetime import datetime, timezone
from fastapi import APIRouter, Depends

from app.core.config import Settings, get_settings
from app.models.schemas import HealthResponse
from app.services.keyword_extractor import get_nlp_pipeline

router = APIRouter(tags=["Health"])


@router.get("/health", response_model=HealthResponse, summary="Service health check")
async def health_check(settings: Settings = Depends(get_settings)) -> HealthResponse:
    """Return current liveness status and loaded NLP/service metadata."""
    _nlp, spacy_model_loaded = get_nlp_pipeline()

    return HealthResponse(
        status="ok",
        service=settings.app_name,
        version=settings.app_version,
        environment=settings.app_env,
        timestamp=datetime.now(timezone.utc),
        capabilities={
            "fastapi": True,
            "nlp_spacy": True,
            "spacy_model_loaded": spacy_model_loaded,
            "scikit_learn": True,
            "ats_scoring": True,
            "job_matching": True,
            "ai_recommendations": True,
            "llm_configured": bool(settings.gemini_api_key or settings.openai_api_key),
        },
    )
