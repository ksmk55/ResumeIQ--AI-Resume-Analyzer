"""Internal service authentication dependencies."""

import hmac
from fastapi import Depends, Header, HTTPException, status

from app.core.config import Settings, get_settings


async def verify_internal_api_key(
    x_api_key: str | None = Header(default=None, alias="X-API-Key"),
    settings: Settings = Depends(get_settings),
) -> None:
    """Validate internal shared API key when configured in environment."""
    expected = settings.ai_service_api_key.strip()
    if not expected:
        if settings.app_env.lower() == "production":
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="AI service internal API key is not configured.",
            )
        return

    if not x_api_key or not hmac.compare_digest(x_api_key.strip(), expected):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or missing internal API key.",
        )
