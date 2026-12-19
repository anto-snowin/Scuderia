from __future__ import annotations

from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

from scuderia_contracts import ExecutionMode


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_prefix="SCUDERIA_",
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    env: Literal["development", "test", "production"] = "development"
    host: str = "127.0.0.1"
    port: int = 8000
    api_prefix: str = "/api/v1"
    log_level: str = "INFO"
    log_format: Literal["console", "json"] = "console"

    database_url: str = "sqlite+aiosqlite:///./var/scuderia.db"
    db_echo: bool = False

    auth_enabled: bool = True
    secret_key: str = Field(default="dev-insecure-change-before-production-32bytes")
    credentials_key: str = Field(default="")
    access_token_ttl_minutes: int = 60
    cors_origins: list[str] = Field(
        default_factory=lambda: ["http://127.0.0.1:3000", "http://localhost:3000"]
    )
    rate_limit_rpm: int = 120

    default_execution_mode: ExecutionMode = ExecutionMode.HYBRID
    max_parallel_tasks: int = Field(default=4, ge=1, le=32)
    task_timeout_seconds: int = Field(default=300, ge=5, le=86400)
    max_task_retries: int = Field(default=2, ge=0, le=10)
    heartbeat_interval_seconds: int = 15

    artifacts_dir: Path = Path("./var/artifacts")
    max_artifact_size_mb: int = Field(default=25, ge=1, le=200)


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
