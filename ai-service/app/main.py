"""FastAPI application factory and middleware setup for ResumeIQ AI Service."""

from contextlib import asynccontextmanager
import json
from typing import AsyncIterator

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app.core.config import get_settings
from app.models.schemas import ServiceInfoResponse
from app.routes.analysis import router as analysis_router
from app.routes.health import router as health_router
from app.routes.resume import router as resume_router
from app.services.keyword_extractor import get_nlp_pipeline

MAX_UPLOAD_BODY_BYTES = 6 * 1024 * 1024  # 6 MB ceiling (5 MB file + multipart framing)
MAX_JSON_BODY_BYTES = 1 * 1024 * 1024    # 1 MB ceiling for JSON requests


class MaxBodySizeMiddleware:
    """Pure ASGI middleware bounding streamed request sizes before parser disk spooling."""

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        method = scope.get("method", "GET").upper()
        if method not in {"POST", "PUT", "PATCH"}:
            await self.app(scope, receive, send)
            return

        path = scope.get("path", "")
        limit = (
            MAX_UPLOAD_BODY_BYTES
            if path == "/parse-resume"
            else MAX_JSON_BODY_BYTES
        )

        headers = dict(scope.get("headers", []))
        raw_content_length = headers.get(b"content-length")
        if raw_content_length:
            try:
                if int(raw_content_length.decode("ascii")) > limit:
                    await self._send_413(send, limit)
                    return
            except ValueError:
                pass

        received_bytes = 0
        exceeded = False

        async def bounded_receive() -> Message:
            nonlocal received_bytes, exceeded
            message = await receive()
            if message["type"] == "http.request":
                body = message.get("body", b"")
                received_bytes += len(body)
                if received_bytes > limit:
                    exceeded = True
                    raise _PayloadTooLargeError()
            return message

        try:
            await self.app(scope, bounded_receive, send)
        except _PayloadTooLargeError:
            if exceeded:
                await self._send_413(send, limit)

    @staticmethod
    async def _send_413(send: Send, limit: int) -> None:
        payload = json.dumps(
            {"detail": f"Request payload exceeds the {limit // (1024 * 1024)} MB limit."}
        ).encode("utf-8")
        await send(
            {
                "type": "http.response.start",
                "status": 413,
                "headers": [
                    (b"content-type", b"application/json"),
                    (b"content-length", str(len(payload)).encode("ascii")),
                ],
            }
        )
        await send({"type": "http.response.body", "body": payload})


class _PayloadTooLargeError(Exception):
    """Internal control-flow signal when streamed body crosses limit."""


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    """Preload spaCy NLP pipeline at startup to prevent cold-request event-loop stalls."""
    get_nlp_pipeline()
    yield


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
        lifespan=lifespan,
    )

    app.add_middleware(MaxBodySizeMiddleware)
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
