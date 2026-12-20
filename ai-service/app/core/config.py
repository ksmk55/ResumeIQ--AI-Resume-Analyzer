"""Typed settings loaded from environment variables for the AI microservice."""

from functools import lru_cache
from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Configuration settings for the ResumeIQ FastAPI service."""

    app_name: str = Field(default="ResumeIQ AI Service", alias="APP_NAME")
    app_version: str = Field(default="0.1.0", alias="APP_VERSION")
    app_env: str = Field(default="development", alias="APP_ENV")
    port: int = Field(default=8000, alias="PORT")
    allowed_origins_raw: str = Field(
        default="http://localhost:3000",
        alias="ALLOWED_ORIGINS",
    )
    ai_service_api_key: str = Field(default="", alias="AI_SERVICE_API_KEY")
    gemini_api_key: str = Field(default="", alias="GEMINI_API_KEY")
    openai_api_key: str = Field(default="", alias="OPENAI_API_KEY")
    llm_provider: str = Field(default="auto", alias="LLM_PROVIDER")
    gemini_model: str = Field(default="gemini-2.5-flash", alias="GEMINI_MODEL")
    openai_model: str = Field(default="gpt-4o-mini", alias="OPENAI_MODEL")

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        populate_by_name=True,
    )

    @property
    def allowed_origins(self) -> list[str]:
        """Parse comma-separated CORS origins, rejecting empty or wildcard entries in production."""
        origins = [
            origin.strip()
            for origin in self.allowed_origins_raw.split(",")
            if origin.strip() and (origin.strip() != "*" or self.is_local_dev)
        ]
        return origins or ["http://localhost:3000"]

    @property
    def is_local_dev(self) -> bool:
        """True only for explicitly non-production local/test environments."""
        return self.app_env.strip().lower() in {"development", "test", "local"}


@lru_cache
def get_settings() -> Settings:
    """Return a cached Settings instance."""
    return Settings()
