from __future__ import annotations

from app.db.models import (
    AgentCapabilityModel,
    AgentMessageModel,
    AgentModel,
    ArtifactModel,
    EventModel,
    TaskDependencyModel,
    TaskModel,
    WorkflowModel,
)
from scuderia_contracts import (
    CONTRACT_SCHEMA_VERSION,
    AgentCapability,
    AgentMessage,
    AgentMessageType,
    AgentProfile,
    AgentProtocol,
    AgentStatus,
    AgentType,
    Artifact,
    ArtifactType,
    AuthScheme,
    CapabilityCategory,
    DependencyCondition,
    DependencyType,
    EventSeverity,
    EventSource,
    EventType,
    ExecutionMode,
    Modality,
    Priority,
    RetryPolicy,
    ScuderiaEvent,
    Task,
    TaskDependency,
    TaskError,
    TaskStatus,
    Workflow,
    WorkflowStatus,
)


def to_capability(model: AgentCapabilityModel) -> AgentCapability:
    return AgentCapability(
        schema_version=CONTRACT_SCHEMA_VERSION,
        id=model.id,
        name=model.name,
        category=CapabilityCategory(model.category),
        description=model.description,
        input_modalities=[Modality(m) for m in model.input_modalities],
        output_modalities=[Modality(m) for m in model.output_modalities],
        tools_supported=list(model.tools_supported or []),
        supports_parallel=model.supports_parallel,
        supports_streaming=model.supports_streaming,
        requires_human_approval=model.requires_human_approval,
        confidence_score=model.confidence_score,
    )


def to_agent_profile(model: AgentModel) -> AgentProfile:
    # NEVER expose encrypted_secret in any mapped contract response.
    return AgentProfile(
        schema_version=CONTRACT_SCHEMA_VERSION,
        id=model.id,
        name=model.name,
        description=model.description,
        agent_type=AgentType(model.agent_type),
        protocol=AgentProtocol(model.protocol),
        endpoint=model.endpoint,
        auth_scheme=AuthScheme(model.auth_scheme),
        credential_ref=model.credential_ref,
        capabilities=[to_capability(cap) for cap in model.capabilities],
        status=AgentStatus(model.status),
        enabled=model.enabled,
        max_concurrency=model.max_concurrency,
        timeout_seconds=model.timeout_seconds,
        metadata=dict(model.metadata_json or {}),
        last_active_at=model.last_active_at,
        created_at=model.created_at,
        updated_at=model.updated_at,
    )


def to_task_dependency(model: TaskDependencyModel) -> TaskDependency:
    return TaskDependency(
        schema_version=CONTRACT_SCHEMA_VERSION,
        id=model.id,
        workflow_id=model.workflow_id,
        task_id=model.task_id,
        depends_on_task_id=model.depends_on_task_id,
        dependency_type=DependencyType(model.dependency_type),
        required_artifact_keys=list(model.required_artifact_keys or []),
        condition=DependencyCondition(model.condition),
        created_at=model.created_at,
    )


def to_task(model: TaskModel) -> Task:
    err = TaskError.model_validate(model.error_json) if model.error_json else None
    return Task(
        schema_version=CONTRACT_SCHEMA_VERSION,
        id=model.id,
        workflow_id=model.workflow_id,
        key=model.key,
        title=model.title,
        description=model.description,
        status=TaskStatus(model.status),
        priority=Priority(model.priority),
        required_capabilities=list(model.required_capabilities),
        preferred_agent_id=model.preferred_agent_id,
        assigned_agent_id=model.assigned_agent_id,
        execution_mode=ExecutionMode(model.execution_mode),
        input_payload=dict(model.input_payload or {}),
        expected_outputs=list(model.expected_outputs or []),
        output_payload=model.output_payload,
        side_effecting=model.side_effecting,
        idempotency_key=model.idempotency_key,
        requires_approval=model.requires_approval,
        retry_policy=RetryPolicy(
            max_retries=model.max_retries,
            backoff_seconds=model.backoff_seconds,
            allow_retry_side_effects=model.allow_retry_side_effects,
        ),
        timeout_seconds=model.timeout_seconds,
        attempt_count=model.attempt_count,
        error=err,
        created_at=model.created_at,
        updated_at=model.updated_at,
        started_at=model.started_at,
        completed_at=model.completed_at,
    )


def to_workflow(model: WorkflowModel) -> Workflow:
    assigned = sorted({t.assigned_agent_id for t in model.tasks if t.assigned_agent_id})
    return Workflow(
        schema_version=CONTRACT_SCHEMA_VERSION,
        id=model.id,
        title=model.title,
        objective=model.objective,
        requirements=list(model.requirements or []),
        execution_mode=ExecutionMode(model.execution_mode),
        status=WorkflowStatus(model.status),
        priority=Priority(model.priority),
        tasks=[to_task(t) for t in model.tasks],
        dependencies=[to_task_dependency(d) for d in model.dependencies],
        assigned_agent_ids=assigned,
        context_snapshot_id=model.context_snapshot_id,
        max_parallel_tasks=model.max_parallel_tasks,
        created_by=model.created_by,
        final_output=model.final_output,
        error_summary=model.error_summary,
        created_at=model.created_at,
        updated_at=model.updated_at,
        started_at=model.started_at,
        completed_at=model.completed_at,
    )


def to_message(model: AgentMessageModel) -> AgentMessage:
    return AgentMessage(
        schema_version=CONTRACT_SCHEMA_VERSION,
        id=model.id,
        workflow_id=model.workflow_id,
        task_id=model.task_id,
        sender_agent_id=model.sender_agent_id,
        recipient_agent_id=model.recipient_agent_id,
        message_type=AgentMessageType(model.message_type),
        subject=model.subject,
        content=model.content,
        payload=dict(model.payload or {}),
        artifact_refs=list(model.artifact_refs or []),
        correlation_id=model.correlation_id,
        reply_to_message_id=model.reply_to_message_id,
        timestamp=model.timestamp,
    )


def to_artifact(model: ArtifactModel) -> Artifact:
    return Artifact(
        schema_version=CONTRACT_SCHEMA_VERSION,
        id=model.id,
        workflow_id=model.workflow_id,
        task_id=model.task_id,
        produced_by_agent_id=model.produced_by_agent_id,
        key=model.key,
        name=model.name,
        artifact_type=ArtifactType(model.artifact_type),
        mime_type=model.mime_type,
        version=model.version,
        checksum_sha256=model.checksum_sha256,
        size_bytes=model.size_bytes,
        storage_uri=model.storage_uri,
        inline_preview=model.inline_preview,
        metadata=dict(model.metadata_json or {}),
        created_at=model.created_at,
    )


def to_event(model: EventModel) -> ScuderiaEvent:
    return ScuderiaEvent(
        schema_version=CONTRACT_SCHEMA_VERSION,
        id=model.id,
        sequence_number=model.sequence_number,
        workflow_id=model.workflow_id,
        task_id=model.task_id,
        agent_id=model.agent_id,
        event_type=EventType(model.event_type),
        severity=EventSeverity(model.severity),
        source=EventSource(model.source),
        payload=dict(model.payload or {}),
        trace_id=model.trace_id,
        timestamp=model.timestamp,
    )
