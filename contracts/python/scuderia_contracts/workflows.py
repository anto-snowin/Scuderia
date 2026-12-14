from __future__ import annotations

from datetime import datetime
from enum import StrEnum
from typing import Any, Literal

from pydantic import Field

from scuderia_contracts.common import (
    CONTRACT_SCHEMA_VERSION,
    ContractModel,
    ExecutionMode,
    Priority,
    TaskError,
)


class WorkflowStatus(StrEnum):
    CREATED = "CREATED"
    PLANNING = "PLANNING"
    READY = "READY"
    RUNNING = "RUNNING"
    PAUSED = "PAUSED"
    WAITING_FOR_APPROVAL = "WAITING_FOR_APPROVAL"
    COMPLETED = "COMPLETED"
    FAILED = "FAILED"
    CANCELLED = "CANCELLED"


class TaskStatus(StrEnum):
    CREATED = "CREATED"
    BLOCKED = "BLOCKED"
    READY = "READY"
    ASSIGNED = "ASSIGNED"
    RUNNING = "RUNNING"
    COMPLETED = "COMPLETED"
    FAILED = "FAILED"
    RETRYING = "RETRYING"
    CANCELLED = "CANCELLED"
    VERIFIED = "VERIFIED"


class DependencyType(StrEnum):
    FINISH_TO_START = "finish_to_start"
    ARTIFACT_BARRIER = "artifact_barrier"
    APPROVAL_GATE = "approval_gate"


class DependencyCondition(StrEnum):
    ALL_SUCCEEDED = "all_succeeded"
    VERIFIED_ONLY = "verified_only"


class RetryPolicy(ContractModel):
    max_retries: int = Field(ge=0, le=10)
    backoff_seconds: float = Field(ge=0.0, le=3600.0)
    allow_retry_side_effects: bool = False


class TaskDependency(ContractModel):
    schema_version: Literal["1.0.0"] = CONTRACT_SCHEMA_VERSION
    id: str = Field(min_length=1, max_length=128)
    workflow_id: str = Field(min_length=1, max_length=128)
    task_id: str = Field(min_length=1, max_length=128)
    depends_on_task_id: str = Field(min_length=1, max_length=128)
    dependency_type: DependencyType
    required_artifact_keys: list[str] = Field(default_factory=list)
    condition: DependencyCondition
    created_at: datetime | None = None


class Task(ContractModel):
    schema_version: Literal["1.0.0"] = CONTRACT_SCHEMA_VERSION
    id: str = Field(min_length=1, max_length=128)
    workflow_id: str = Field(min_length=1, max_length=128)
    key: str = Field(min_length=1, max_length=128, pattern=r"^[a-zA-Z][a-zA-Z0-9._-]*$")
    title: str = Field(min_length=1, max_length=240)
    description: str = Field(min_length=1, max_length=4000)
    status: TaskStatus
    priority: Priority
    required_capabilities: list[str] = Field(min_length=1)
    preferred_agent_id: str | None = Field(default=None, max_length=128)
    assigned_agent_id: str | None = Field(default=None, max_length=128)
    execution_mode: ExecutionMode
    input_payload: dict[str, Any] = Field(default_factory=dict)
    expected_outputs: list[str] = Field(default_factory=list)
    output_payload: dict[str, Any] | None = None
    side_effecting: bool
    idempotency_key: str | None = Field(default=None, max_length=256)
    requires_approval: bool
    retry_policy: RetryPolicy
    timeout_seconds: int = Field(ge=5, le=86400)
    attempt_count: int = Field(ge=0)
    error: TaskError | None = None
    created_at: datetime | None = None
    updated_at: datetime | None = None
    started_at: datetime | None = None
    completed_at: datetime | None = None


class Workflow(ContractModel):
    schema_version: Literal["1.0.0"] = CONTRACT_SCHEMA_VERSION
    id: str = Field(min_length=1, max_length=128)
    title: str = Field(min_length=1, max_length=240)
    objective: str = Field(min_length=5, max_length=8000)
    requirements: list[str]
    execution_mode: ExecutionMode
    status: WorkflowStatus
    priority: Priority
    tasks: list[Task]
    dependencies: list[TaskDependency]
    assigned_agent_ids: list[str] = Field(default_factory=list)
    context_snapshot_id: str | None = Field(default=None, max_length=128)
    max_parallel_tasks: int = Field(ge=1, le=32)
    created_by: str | None = Field(default=None, max_length=128)
    final_output: dict[str, Any] | None = None
    error_summary: str | None = Field(default=None, max_length=2000)
    created_at: datetime | None = None
    updated_at: datetime | None = None
    started_at: datetime | None = None
    completed_at: datetime | None = None
