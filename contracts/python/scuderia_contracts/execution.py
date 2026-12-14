from __future__ import annotations

from collections.abc import AsyncIterator
from datetime import datetime
from enum import StrEnum
from typing import Any, Literal, Protocol, runtime_checkable

from pydantic import Field

from scuderia_contracts.agents import AgentProfile
from scuderia_contracts.common import (
    API_VERSION,
    CONTRACT_SCHEMA_VERSION,
    ContractError,
    ContractModel,
    TaskError,
)
from scuderia_contracts.sync import AgentMessage, Artifact, ScuderiaEvent
from scuderia_contracts.workflows import Workflow


class AgentExecutionStatus(StrEnum):
    COMPLETED = "completed"
    FAILED = "failed"
    WAITING_FOR_APPROVAL = "waiting_for_approval"
    CANCELLED = "cancelled"


class ExecutionMetrics(ContractModel):
    duration_ms: int = Field(default=0, ge=0)
    token_usage: int | None = Field(default=None, ge=0)
    cost_usd: float | None = Field(default=None, ge=0.0)


class AgentExecutionRequest(ContractModel):
    schema_version: Literal["1.0.0"] = CONTRACT_SCHEMA_VERSION
    execution_id: str = Field(min_length=1, max_length=128)
    workflow_id: str = Field(min_length=1, max_length=128)
    task_id: str = Field(min_length=1, max_length=128)
    attempt_number: int = Field(ge=1)
    agent_id: str = Field(min_length=1, max_length=128)
    task_key: str = Field(min_length=1, max_length=128)
    objective: str = Field(min_length=1, max_length=8000)
    instructions: str = Field(min_length=1, max_length=16000)
    required_capabilities: list[str] = Field(min_length=1)
    input_payload: dict[str, Any] = Field(default_factory=dict)
    context_snapshot: dict[str, Any] = Field(default_factory=dict)
    input_artifacts: list[Artifact] = Field(default_factory=list)
    idempotency_key: str = Field(min_length=1, max_length=256)
    timeout_seconds: int = Field(ge=5, le=86400)
    callback_url: str | None = Field(default=None, max_length=1024)
    trace_id: str | None = Field(default=None, max_length=128)


class AgentExecutionResult(ContractModel):
    schema_version: Literal["1.0.0"] = CONTRACT_SCHEMA_VERSION
    execution_id: str = Field(min_length=1, max_length=128)
    workflow_id: str = Field(min_length=1, max_length=128)
    task_id: str = Field(min_length=1, max_length=128)
    attempt_number: int = Field(ge=1)
    agent_id: str = Field(min_length=1, max_length=128)
    status: AgentExecutionStatus
    summary: str = Field(min_length=1, max_length=4000)
    output_payload: dict[str, Any] = Field(default_factory=dict)
    produced_artifacts: list[Artifact] = Field(default_factory=list)
    emitted_messages: list[AgentMessage] = Field(default_factory=list)
    error: ContractError | None = None
    metrics: ExecutionMetrics | None = None
    completed_at: datetime


@runtime_checkable
class AgentExecutionInterface(Protocol):
    async def execute(self, request: AgentExecutionRequest) -> AgentExecutionResult: ...

    async def cancel(self, execution_id: str) -> bool: ...

    async def health_check(self, agent: AgentProfile) -> bool: ...


class RuntimeCapabilities(ContractModel):
    schema_version: Literal["1.0.0"] = CONTRACT_SCHEMA_VERSION
    api_version: Literal["v1"] = API_VERSION
    supports_persistence: bool
    supports_sse: bool
    supports_external_agents: bool
    supports_a2a: bool
    supports_mcp: bool
    supports_recovery: bool


class RuntimeHealthState(StrEnum):
    HEALTHY = "healthy"
    DEGRADED = "degraded"
    UNAVAILABLE = "unavailable"


class RuntimeHealthStatus(ContractModel):
    schema_version: Literal["1.0.0"] = CONTRACT_SCHEMA_VERSION
    reachable: bool
    status: RuntimeHealthState
    version: str = Field(min_length=1, max_length=64)
    active_workflows: int = Field(ge=0)
    registered_agents: int = Field(ge=0)
    checked_at: datetime


@runtime_checkable
class RuntimeAdapterContract(Protocol):
    async def detect_health(self) -> RuntimeHealthStatus: ...

    async def get_capabilities(self) -> RuntimeCapabilities: ...

    async def create_workflow(self, workflow: Workflow) -> Workflow: ...

    async def get_workflow(self, workflow_id: str) -> Workflow: ...

    async def list_workflows(self) -> list[Workflow]: ...

    async def start_workflow(self, workflow_id: str) -> Workflow: ...

    async def pause_workflow(self, workflow_id: str) -> Workflow: ...

    async def resume_workflow(self, workflow_id: str) -> Workflow: ...

    async def cancel_workflow(self, workflow_id: str) -> Workflow: ...

    async def register_agent(self, agent: AgentProfile) -> AgentProfile: ...

    async def list_agents(self) -> list[AgentProfile]: ...

    async def publish_message(self, message: AgentMessage) -> AgentMessage: ...

    def subscribe_events(
        self,
        workflow_id: str,
        after_sequence: int = 0,
    ) -> AsyncIterator[ScuderiaEvent]: ...


class HostPlatformKind(StrEnum):
    ANTIGRAVITY = "antigravity"
    CLAUDE_CODE = "claude_code"
    CODEX = "codex"
    GEMINI_CLI = "gemini_cli"
    GENERIC_HOST = "generic_host"
    BROWSER_LOCAL = "browser_local"


class WorkspaceMode(StrEnum):
    INHERIT = "inherit"
    BRANCH = "branch"
    SHARE = "share"


class HostCapabilities(ContractModel):
    schema_version: Literal["1.0.0"] = CONTRACT_SCHEMA_VERSION
    platform: HostPlatformKind
    supports_subagents: bool
    supports_parallel_delegation: bool
    supports_background_tasks: bool
    supports_mcp_tools: bool
    supports_workspace_isolation: bool
    max_concurrent_subagents: int = Field(ge=1, le=64)


class HostDelegationRequest(ContractModel):
    schema_version: Literal["1.0.0"] = CONTRACT_SCHEMA_VERSION
    workflow_id: str = Field(min_length=1, max_length=128)
    task_id: str = Field(min_length=1, max_length=128)
    task_key: str = Field(min_length=1, max_length=128)
    role_title: str = Field(min_length=2, max_length=120)
    objective: str = Field(min_length=1, max_length=8000)
    instructions: str = Field(min_length=1, max_length=16000)
    required_capabilities: list[str] = Field(min_length=1)
    context_summary: str = Field(default="", max_length=16000)
    input_artifacts: list[Artifact] = Field(default_factory=list)
    allowed_tools: list[str] = Field(default_factory=list)
    workspace_mode: WorkspaceMode
    requires_approval: bool


class HostDelegationResult(ContractModel):
    schema_version: Literal["1.0.0"] = CONTRACT_SCHEMA_VERSION
    workflow_id: str = Field(min_length=1, max_length=128)
    task_id: str = Field(min_length=1, max_length=128)
    host_delegation_id: str = Field(min_length=1, max_length=256)
    status: AgentExecutionStatus
    output_summary: str = Field(min_length=1, max_length=4000)
    output_payload: dict[str, Any] = Field(default_factory=dict)
    produced_artifacts: list[Artifact] = Field(default_factory=list)
    error: TaskError | None = None


@runtime_checkable
class HostExecutionAdapterContract(Protocol):
    async def probe_capabilities(self) -> HostCapabilities: ...

    async def delegate_task(self, request: HostDelegationRequest) -> HostDelegationResult: ...

    async def cancel_delegation(self, host_delegation_id: str) -> bool: ...

    async def sync_to_runtime(self, workflow_id: str, event: ScuderiaEvent) -> None: ...
