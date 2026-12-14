from __future__ import annotations

from enum import StrEnum
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field

CONTRACT_SCHEMA_VERSION: Literal["1.0.0"] = "1.0.0"
API_VERSION: Literal["v1"] = "v1"


class ExecutionMode(StrEnum):
    HOST = "host"
    RUNTIME = "runtime"
    HYBRID = "hybrid"


class Priority(StrEnum):
    LOW = "low"
    NORMAL = "normal"
    HIGH = "high"
    CRITICAL = "critical"


class ContractModel(BaseModel):
    model_config = ConfigDict(extra="forbid", populate_by_name=True)


class ContractError(ContractModel):
    code: str = Field(min_length=1, max_length=128)
    message: str = Field(min_length=1, max_length=2000)
    retryable: bool
    details: dict[str, Any] | None = None


class TaskError(ContractModel):
    code: str = Field(min_length=1, max_length=128)
    message: str = Field(min_length=1, max_length=2000)
    retryable: bool
