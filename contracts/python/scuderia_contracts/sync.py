from __future__ import annotations

from datetime import datetime
from enum import StrEnum
from typing import Any, Literal

from pydantic import Field

from scuderia_contracts.common import CONTRACT_SCHEMA_VERSION, ContractModel


class ArtifactType(StrEnum):
    DOCUMENT = "document"
    CODE = "code"
    DIAGRAM = "diagram"
    DATASET = "dataset"
    PLAN = "plan"
    REPORT = "report"
    PATCH = "patch"
    BINARY = "binary"
    OTHER = "other"


class Artifact(ContractModel):
    schema_version: Literal["1.0.0"] = CONTRACT_SCHEMA_VERSION
    id: str = Field(min_length=1, max_length=128)
    workflow_id: str = Field(min_length=1, max_length=128)
    task_id: str = Field(min_length=1, max_length=128)
    produced_by_agent_id: str = Field(min_length=1, max_length=128)
    key: str = Field(min_length=1, max_length=128, pattern=r"^[a-zA-Z][a-zA-Z0-9._-]*$")
    name: str = Field(min_length=1, max_length=256)
    artifact_type: ArtifactType
    mime_type: str = Field(min_length=3, max_length=128)
    version: int = Field(ge=1)
    checksum_sha256: str = Field(pattern=r"^[a-f0-9]{64}$")
    size_bytes: int = Field(ge=0)
    storage_uri: str = Field(min_length=1, max_length=1024)
    inline_preview: str | None = Field(default=None, max_length=16000)
    metadata: dict[str, Any] = Field(default_factory=dict)
    created_at: datetime


class AgentMessageType(StrEnum):
    TASK_HANDOFF = "task_handoff"
    CONTEXT_UPDATE = "context_update"
    ARTIFACT_SHARE = "artifact_share"
    STATUS_REPORT = "status_report"
    CLARIFICATION_REQUEST = "clarification_request"
    CONFLICT_NOTICE = "conflict_notice"
    APPROVAL_REQUEST = "approval_request"
    VERIFICATION_RESULT = "verification_result"
    SYSTEM_NOTICE = "system_notice"


class AgentMessage(ContractModel):
    schema_version: Literal["1.0.0"] = CONTRACT_SCHEMA_VERSION
    id: str = Field(min_length=1, max_length=128)
    workflow_id: str = Field(min_length=1, max_length=128)
    task_id: str | None = Field(default=None, max_length=128)
    sender_agent_id: str = Field(min_length=1, max_length=128)
    recipient_agent_id: str | None = Field(default=None, max_length=128)
    message_type: AgentMessageType
    subject: str = Field(min_length=1, max_length=240)
    content: str = Field(min_length=1, max_length=16000)
    payload: dict[str, Any] = Field(default_factory=dict)
    artifact_refs: list[str] = Field(default_factory=list)
    correlation_id: str | None = Field(default=None, max_length=128)
    reply_to_message_id: str | None = Field(default=None, max_length=128)
    timestamp: datetime


class EventType(StrEnum):
    WORKFLOW_CREATED = "workflow.created"
    WORKFLOW_PLANNED = "workflow.planned"
    WORKFLOW_STARTED = "workflow.started"
    WORKFLOW_PAUSED = "workflow.paused"
    WORKFLOW_RESUMED = "workflow.resumed"
    WORKFLOW_WAITING_APPROVAL = "workflow.waiting_approval"
    WORKFLOW_COMPLETED = "workflow.completed"
    WORKFLOW_FAILED = "workflow.failed"
    WORKFLOW_CANCELLED = "workflow.cancelled"
    TASK_CREATED = "task.created"
    TASK_BLOCKED = "task.blocked"
    TASK_READY = "task.ready"
    TASK_ASSIGNED = "task.assigned"
    TASK_STARTED = "task.started"
    TASK_COMPLETED = "task.completed"
    TASK_VERIFIED = "task.verified"
    TASK_FAILED = "task.failed"
    TASK_RETRYING = "task.retrying"
    TASK_CANCELLED = "task.cancelled"
    AGENT_REGISTERED = "agent.registered"
    AGENT_UPDATED = "agent.updated"
    AGENT_STATUS_CHANGED = "agent.status_changed"
    MESSAGE_SENT = "message.sent"
    ARTIFACT_CREATED = "artifact.created"
    CONTEXT_UPDATED = "context.updated"
    BARRIER_SATISFIED = "barrier.satisfied"
    CONFLICT_DETECTED = "conflict.detected"
    CONFLICT_RESOLVED = "conflict.resolved"
    RECOVERY_TRIGGERED = "recovery.triggered"
    APPROVAL_REQUESTED = "approval.requested"
    APPROVAL_DECIDED = "approval.decided"


class EventSeverity(StrEnum):
    DEBUG = "debug"
    INFO = "info"
    WARNING = "warning"
    ERROR = "error"
    CRITICAL = "critical"


class EventSource(StrEnum):
    SKILL = "skill"
    ORCHESTRATOR = "orchestrator"
    SCHEDULER = "scheduler"
    SYNC_ENGINE = "sync_engine"
    ADAPTER = "adapter"
    RECOVERY = "recovery"
    SECURITY = "security"
    USER = "user"


class ScuderiaEvent(ContractModel):
    schema_version: Literal["1.0.0"] = CONTRACT_SCHEMA_VERSION
    id: str = Field(min_length=1, max_length=128)
    sequence_number: int = Field(ge=1)
    workflow_id: str = Field(min_length=1, max_length=128)
    task_id: str | None = Field(default=None, max_length=128)
    agent_id: str | None = Field(default=None, max_length=128)
    event_type: EventType
    severity: EventSeverity
    source: EventSource
    payload: dict[str, Any]
    trace_id: str | None = Field(default=None, max_length=128)
    timestamp: datetime
