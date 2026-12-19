from __future__ import annotations

from datetime import datetime
from enum import StrEnum
from typing import Any, Literal

from pydantic import Field

from scuderia_contracts.common import CONTRACT_SCHEMA_VERSION, ContractModel


class AgentType(StrEnum):
    HOST = "host"
    NATIVE = "native"
    EXTERNAL = "external"
    A2A = "a2a"
    MCP = "mcp"
    CUSTOM = "custom"


class AgentProtocol(StrEnum):
    HOST_SUBAGENT = "host_subagent"
    SCUDERIA_NATIVE = "scuderia_native"
    HTTP_REST = "http_rest"
    A2A_V1 = "a2a_v1"
    MCP_STDIO = "mcp_stdio"
    MCP_SSE = "mcp_sse"
    CUSTOM = "custom"


class AgentStatus(StrEnum):
    AVAILABLE = "available"
    BUSY = "busy"
    RUNNING = "running"
    WAITING = "waiting"
    FAILED = "failed"
    OFFLINE = "offline"


class AuthScheme(StrEnum):
    NONE = "none"
    BEARER_SECRET_REF = "bearer_secret_ref"  # noqa: S105
    HMAC_SECRET_REF = "hmac_secret_ref"  # noqa: S105
    OAUTH2_REF = "oauth2_ref"
    HOST_MANAGED = "host_managed"


class CapabilityCategory(StrEnum):
    RESEARCH = "research"
    ARCHITECTURE = "architecture"
    PLANNING = "planning"
    CODING = "coding"
    REVIEW = "review"
    TESTING = "testing"
    DOCUMENTATION = "documentation"
    ORCHESTRATION = "orchestration"
    TOOL_EXECUTION = "tool_execution"
    VERIFICATION = "verification"
    CUSTOM = "custom"


class Modality(StrEnum):
    TEXT = "text"
    JSON = "json"
    CODE = "code"
    ARTIFACT = "artifact"
    STRUCTURED_PLAN = "structured_plan"


class AgentCapability(ContractModel):
    schema_version: Literal["1.0.0"] = CONTRACT_SCHEMA_VERSION
    id: str = Field(min_length=1, max_length=128)
    name: str = Field(min_length=2, max_length=128, pattern=r"^[a-z][a-z0-9._-]*$")
    category: CapabilityCategory
    description: str = Field(min_length=1, max_length=1000)
    input_modalities: list[Modality] = Field(min_length=1)
    output_modalities: list[Modality] = Field(min_length=1)
    tools_supported: list[str] = Field(default_factory=list)
    supports_parallel: bool
    supports_streaming: bool
    requires_human_approval: bool
    confidence_score: float = Field(default=1.0, ge=0.0, le=1.0)


class AgentProfile(ContractModel):
    schema_version: Literal["1.0.0"] = CONTRACT_SCHEMA_VERSION
    id: str = Field(min_length=1, max_length=128)
    name: str = Field(min_length=2, max_length=128)
    description: str = Field(min_length=1, max_length=2000)
    agent_type: AgentType
    protocol: AgentProtocol
    endpoint: str | None = Field(default=None, max_length=1024)
    auth_scheme: AuthScheme
    credential_ref: str | None = Field(default=None, max_length=256)
    capabilities: list[AgentCapability]
    status: AgentStatus
    enabled: bool
    max_concurrency: int = Field(ge=1, le=64)
    timeout_seconds: int = Field(ge=5, le=86400)
    metadata: dict[str, Any] = Field(default_factory=dict)
    last_active_at: datetime | None = None
    created_at: datetime | None = None
    updated_at: datetime | None = None
