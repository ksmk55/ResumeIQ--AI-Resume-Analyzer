"""Internal service authentication dependencies."""

import hmac
from fastapi import Depends, Header, HTTPException, status

from app.core.config import Settings, get_settings

PLACEHOLDER_API_KEYS = {
    "dev-internal-secret",
    "replace-with-shared-internal-secret",
    "replace-with-internal-shared-secret",
    "changeme",
    "secret",
}


async def verify_internal_api_key(
    x_api_key: str | None = Header(default=None, alias="X-API-Key"),
    settings: Settings = Depends(get_settings),
) -> None:
    """Validate internal shared API key, failing closed outside local/test environments."""
    expected = settings.ai_service_api_key.strip()
    is_local_dev = settings.is_local_dev

    if not expected or (not is_local_dev and expected.lower() in PLACEHOLDER_API_KEYS):
        if not is_local_dev:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="AI service internal API key is not securely configured.",
            )
        if not expected:
            return

    if not x_api_key or not hmac.compare_digest(x_api_key.strip(), expected):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or missing internal API key.",
        )
