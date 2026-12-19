from __future__ import annotations

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field

from scuderia_contracts import (
    AgentMessageType,
    AgentProtocol,
    AgentStatus,
    AgentType,
    ArtifactType,
    AuthScheme,
    CapabilityCategory,
    DependencyCondition,
    DependencyType,
    ExecutionMode,
    Modality,
    Priority,
    RetryPolicy,
)


class StrictDTO(BaseModel):
    model_config = ConfigDict(extra="forbid")


class CapabilityInput(StrictDTO):
    name: str = Field(min_length=2, max_length=128, pattern=r"^[a-z][a-z0-9._-]*$")
    category: CapabilityCategory
    description: str = Field(min_length=1, max_length=1000)
    input_modalities: list[Modality] = Field(default_factory=lambda: [Modality.TEXT, Modality.JSON])
    output_modalities: list[Modality] = Field(
        default_factory=lambda: [Modality.TEXT, Modality.JSON]
    )
    tools_supported: list[str] = Field(default_factory=list)
    supports_parallel: bool = True
    supports_streaming: bool = False
    requires_human_approval: bool = False
    confidence_score: float = Field(default=1.0, ge=0.0, le=1.0)


class AgentRegisterRequest(StrictDTO):
    name: str = Field(min_length=2, max_length=128)
    description: str = Field(min_length=1, max_length=2000)
    agent_type: AgentType
    protocol: AgentProtocol
    endpoint: str | None = Field(default=None, max_length=1024)
    auth_scheme: AuthScheme = AuthScheme.NONE
    credential_ref: str | None = Field(default=None, max_length=256)
    secret_value: str | None = Field(
        default=None,
        description="Write-only secret encrypted server-side; never returned in API responses.",
    )
    capabilities: list[CapabilityInput] = Field(min_length=1)
    enabled: bool = True
    max_concurrency: int = Field(default=2, ge=1, le=64)
    timeout_seconds: int = Field(default=300, ge=5, le=86400)
    metadata: dict[str, Any] = Field(default_factory=dict)


class AgentUpdateRequest(StrictDTO):
    name: str | None = Field(default=None, min_length=2, max_length=128)
    description: str | None = Field(default=None, min_length=1, max_length=2000)
    endpoint: str | None = Field(default=None, max_length=1024)
    status: AgentStatus | None = None
    enabled: bool | None = None
    max_concurrency: int | None = Field(default=None, ge=1, le=64)
    timeout_seconds: int | None = Field(default=None, ge=5, le=86400)
    metadata: dict[str, Any] | None = None


class TaskCreateInput(StrictDTO):
    key: str = Field(min_length=1, max_length=128, pattern=r"^[a-zA-Z][a-zA-Z0-9._-]*$")
    title: str = Field(min_length=1, max_length=240)
    description: str = Field(min_length=1, max_length=4000)
    priority: Priority = Priority.NORMAL
    required_capabilities: list[str] = Field(min_length=1)
    preferred_agent_id: str | None = Field(default=None, max_length=128)
    execution_mode: ExecutionMode | None = None
    input_payload: dict[str, Any] = Field(default_factory=dict)
    expected_outputs: list[str] = Field(default_factory=list)
    side_effecting: bool = False
    idempotency_key: str | None = Field(default=None, max_length=256)
    requires_approval: bool = False
    retry_policy: RetryPolicy | None = None
    timeout_seconds: int | None = Field(default=None, ge=5, le=86400)


class DependencyCreateInput(StrictDTO):
    task_key: str = Field(min_length=1, max_length=128)
    depends_on_task_key: str = Field(min_length=1, max_length=128)
    dependency_type: DependencyType = DependencyType.FINISH_TO_START
    required_artifact_keys: list[str] = Field(default_factory=list)
    condition: DependencyCondition = DependencyCondition.ALL_SUCCEEDED


class WorkflowCreateRequest(StrictDTO):
    title: str = Field(min_length=1, max_length=240)
    objective: str = Field(min_length=5, max_length=8000)
    requirements: list[str] = Field(default_factory=list)
    execution_mode: ExecutionMode = ExecutionMode.HYBRID
    priority: Priority = Priority.NORMAL
    max_parallel_tasks: int = Field(default=4, ge=1, le=32)
    tasks: list[TaskCreateInput] = Field(min_length=1)
    dependencies: list[DependencyCreateInput] = Field(default_factory=list)


class TaskAssignRequest(StrictDTO):
    agent_id: str = Field(min_length=1, max_length=128)


class ArtifactInput(StrictDTO):
    key: str = Field(min_length=1, max_length=128, pattern=r"^[a-zA-Z][a-zA-Z0-9._-]*$")
    name: str = Field(min_length=1, max_length=256)
    artifact_type: ArtifactType = ArtifactType.DOCUMENT
    mime_type: str = Field(default="text/plain", min_length=3, max_length=128)
    content: str = Field(min_length=0)
    metadata: dict[str, Any] = Field(default_factory=dict)


class TaskCompleteRequest(StrictDTO):
    status: Literal["COMPLETED", "FAILED", "VERIFIED"] = "COMPLETED"
    summary: str = Field(default="Task completed.", max_length=4000)
    output_payload: dict[str, Any] = Field(default_factory=dict)
    artifacts: list[ArtifactInput] = Field(default_factory=list)
    error_code: str | None = None
    error_message: str | None = None
    retryable: bool = False


class MessageCreateRequest(StrictDTO):
    workflow_id: str = Field(min_length=1, max_length=128)
    task_id: str | None = None
    sender_agent_id: str = Field(min_length=1, max_length=128)
    recipient_agent_id: str | None = None
    message_type: AgentMessageType
    subject: str = Field(min_length=1, max_length=240)
    content: str = Field(min_length=1, max_length=16000)
    payload: dict[str, Any] = Field(default_factory=dict)
    artifact_refs: list[str] = Field(default_factory=list)
    correlation_id: str | None = None
    reply_to_message_id: str | None = None


class ApprovalDecisionRequest(StrictDTO):
    decision: Literal["approved", "rejected"]
    note: str | None = Field(default=None, max_length=2000)


class ApprovalResponse(BaseModel):
    id: str
    workflow_id: str
    task_id: str | None
    reason: str
    status: str
    requested_by: str
    decided_by: str | None
    decision_note: str | None
    requested_at: datetime
    decided_at: datetime | None


class TaskAttemptResponse(BaseModel):
    id: str
    workflow_id: str
    task_id: str
    agent_id: str | None
    attempt_number: int
    status: str
    idempotency_key: str | None
    summary: str | None
    output_payload: dict[str, Any] | None
    error_json: dict[str, Any] | None
    duration_ms: int | None
    started_at: datetime
    completed_at: datetime | None


class AgentHealthResponse(BaseModel):
    agent_id: str
    reachable: bool
    status: AgentStatus
    detail: str


class AuthRegisterRequest(StrictDTO):
    email: str = Field(min_length=5, max_length=255)
    display_name: str = Field(min_length=2, max_length=128)
    password: str = Field(min_length=8, max_length=256)


class AuthTokenRequest(StrictDTO):
    email: str = Field(min_length=5, max_length=255)
    password: str = Field(min_length=1, max_length=256)


class AuthTokenResponse(BaseModel):
    access_token: str
    token_type: Literal["bearer"] = "bearer"  # noqa: S105
    user_id: str
    email: str
    role: str
