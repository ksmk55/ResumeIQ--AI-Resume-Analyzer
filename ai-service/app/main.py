"""FastAPI application factory and middleware setup for ResumeIQ AI Service."""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import get_settings
from app.models.schemas import ServiceInfoResponse
from app.routes.analysis import router as analysis_router
from app.routes.health import router as health_router
from app.routes.resume import router as resume_router


def create_app() -> FastAPI:
    """Build and configure the FastAPI application instance."""
    settings = get_settings()
    is_dev = settings.app_env.lower() == "development"

    app = FastAPI(
        title=settings.app_name,
        version=settings.app_version,
        description="Python document processing, NLP, TF-IDF similarity, and ATS analysis service for ResumeIQ.",
        docs_url="/docs" if is_dev else None,
        redoc_url="/redoc" if is_dev else None,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.allowed_origins,
        allow_credentials=False,
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type", "X-API-Key"],
    )

    app.include_router(health_router)
    app.include_router(resume_router)
    app.include_router(analysis_router)

    @app.get("/", response_model=ServiceInfoResponse, tags=["Root"])
    async def root() -> ServiceInfoResponse:
        """Return minimal service metadata."""
        return ServiceInfoResponse(
            name=settings.app_name,
            version=settings.app_version,
            docs_url="/docs" if is_dev else None,
        )

    return app


app = create_app()
