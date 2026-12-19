from __future__ import annotations

import asyncio
import hashlib

import pytest
from app.adapters.native import NativeAgentAdapter
from app.adapters.registry import AdapterDispatcher
from app.core.config import Settings
from app.db.base import new_id, utc_now
from app.db.models import AgentCapabilityModel, AgentModel
from app.orchestration.orchestrator import WorkflowOrchestrator
from app.schemas.api import DependencyCreateInput, TaskCreateInput, WorkflowCreateRequest
from app.sync.artifacts import ArtifactManager
from app.sync.communication import CommunicationManager
from app.sync.events import EventManager
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from scuderia_contracts import (
    CONTRACT_SCHEMA_VERSION,
    AgentExecutionRequest,
    AgentExecutionResult,
    AgentExecutionStatus,
    AgentMessageType,
    AgentProtocol,
    AgentType,
    Artifact,
    ArtifactType,
    AuthScheme,
    CapabilityCategory,
    ContractError,
    DependencyType,
    EventType,
    ExecutionMode,
    Modality,
    Priority,
    RetryPolicy,
    WorkflowStatus,
)


def _make_artifact(req: AgentExecutionRequest, key: str, name: str, text: str) -> Artifact:
    raw = text.encode("utf-8")
    return Artifact(
        schema_version=CONTRACT_SCHEMA_VERSION,
        id=new_id("art"),
        workflow_id=req.workflow_id,
        task_id=req.task_id,
        produced_by_agent_id=req.agent_id,
        key=key,
        name=name,
        artifact_type=ArtifactType.DOCUMENT,
        mime_type="text/markdown",
        version=1,
        checksum_sha256=hashlib.sha256(raw).hexdigest(),
        size_bytes=len(raw),
        storage_uri=f"artifact://{req.workflow_id}/{key}.v1.blob",
        inline_preview=text,
        created_at=utc_now(),
    )


@pytest.mark.e2e
async def test_four_agent_parallel_workflow_with_failure_recovery(
    test_settings: Settings,
    session_factory: async_sessionmaker[AsyncSession],
) -> None:
    """E2E: Research -> Architecture -> parallel(Frontend, Backend w/ retry) -> Review."""
    # Seed 4 specialized autonomous agents + 1 MCP tool (must NOT receive autonomous tasks)
    async with session_factory() as session:
        specs = [
            (
                "agt_research",
                "Research Agent",
                AgentType.NATIVE,
                AgentProtocol.SCUDERIA_NATIVE,
                "research.analysis",
                CapabilityCategory.RESEARCH,
            ),
            (
                "agt_arch",
                "Architecture Agent",
                AgentType.NATIVE,
                AgentProtocol.SCUDERIA_NATIVE,
                "architecture.design",
                CapabilityCategory.ARCHITECTURE,
            ),
            (
                "agt_dev",
                "Development Agent",
                AgentType.NATIVE,
                AgentProtocol.SCUDERIA_NATIVE,
                "coding.implementation",
                CapabilityCategory.CODING,
            ),
            (
                "agt_review",
                "Review Agent",
                AgentType.NATIVE,
                AgentProtocol.SCUDERIA_NATIVE,
                "review.verification",
                CapabilityCategory.REVIEW,
            ),
            (
                "agt_mcp_tool",
                "MCP Docs Tool",
                AgentType.MCP,
                AgentProtocol.MCP_STDIO,
                "research.analysis",
                CapabilityCategory.TOOL_EXECUTION,
            ),
        ]
        for aid, name, atype, proto, cap, cat in specs:
            agent = AgentModel(
                id=aid,
                name=name,
                description=f"{name} specialization",
                agent_type=atype.value,
                protocol=proto.value,
                auth_scheme=AuthScheme.NONE.value,
                status="available",
                enabled=True,
                max_concurrency=4,
                timeout_seconds=30,
            )
            agent.capabilities.append(
                AgentCapabilityModel(
                    id=new_id("cap"),
                    agent_id=aid,
                    name=cap,
                    category=cat.value,
                    description=cap,
                    input_modalities=[Modality.TEXT.value],
                    output_modalities=[Modality.TEXT.value],
                    supports_parallel=True,
                    supports_streaming=False,
                    requires_human_approval=False,
                    confidence_score=1.0,
                )
            )
            session.add(agent)
        await session.commit()

    adapter = NativeAgentAdapter()
    execution_order: list[str] = []
    parallel_active: set[str] = set()
    observed_parallel = False
    backend_failed_once = False

    async def research_handler(req: AgentExecutionRequest) -> AgentExecutionResult:
        execution_order.append(req.task_key)
        assert req.agent_id == "agt_research"  # MCP tool must never be picked
        art = _make_artifact(req, "research-brief", "Research Brief", "Findings: modular DAG.")
        return AgentExecutionResult(
            schema_version=CONTRACT_SCHEMA_VERSION,
            execution_id=req.execution_id,
            workflow_id=req.workflow_id,
            task_id=req.task_id,
            attempt_number=req.attempt_number,
            agent_id=req.agent_id,
            status=AgentExecutionStatus.COMPLETED,
            summary="Research complete.",
            output_payload={"findings": "modular DAG"},
            produced_artifacts=[art],
            emitted_messages=[],
            completed_at=utc_now(),
        )

    async def arch_handler(req: AgentExecutionRequest) -> AgentExecutionResult:
        execution_order.append(req.task_key)
        assert "research" in req.context_snapshot
        art = _make_artifact(req, "architecture-spec", "Architecture Spec", "6-layer spec.")
        return AgentExecutionResult(
            schema_version=CONTRACT_SCHEMA_VERSION,
            execution_id=req.execution_id,
            workflow_id=req.workflow_id,
            task_id=req.task_id,
            attempt_number=req.attempt_number,
            agent_id=req.agent_id,
            status=AgentExecutionStatus.COMPLETED,
            summary="Architecture designed.",
            output_payload={"layers": 6},
            produced_artifacts=[art],
            emitted_messages=[],
            completed_at=utc_now(),
        )

    async def dev_handler(req: AgentExecutionRequest) -> AgentExecutionResult:
        nonlocal observed_parallel, backend_failed_once
        parallel_active.add(req.task_key)
        await asyncio.sleep(0.05)
        if len(parallel_active) >= 2:
            observed_parallel = True

        try:
            if req.task_key == "dev-backend" and not backend_failed_once:
                backend_failed_once = True
                return AgentExecutionResult(
                    schema_version=CONTRACT_SCHEMA_VERSION,
                    execution_id=req.execution_id,
                    workflow_id=req.workflow_id,
                    task_id=req.task_id,
                    attempt_number=req.attempt_number,
                    agent_id=req.agent_id,
                    status=AgentExecutionStatus.FAILED,
                    summary="Simulated transient backend timeout.",
                    output_payload={},
                    produced_artifacts=[],
                    emitted_messages=[],
                    error=ContractError(
                        code="SIMULATED_TIMEOUT",
                        message="Transient failure on attempt 1.",
                        retryable=True,
                    ),
                    completed_at=utc_now(),
                )
            execution_order.append(req.task_key)
            art = _make_artifact(req, f"{req.task_key}-out", req.task_key, "Implemented.")
            return AgentExecutionResult(
                schema_version=CONTRACT_SCHEMA_VERSION,
                execution_id=req.execution_id,
                workflow_id=req.workflow_id,
                task_id=req.task_id,
                attempt_number=req.attempt_number,
                agent_id=req.agent_id,
                status=AgentExecutionStatus.COMPLETED,
                summary=f"{req.task_key} complete.",
                output_payload={"built": req.task_key},
                produced_artifacts=[art],
                emitted_messages=[],
                completed_at=utc_now(),
            )
        finally:
            parallel_active.discard(req.task_key)

    async def review_handler(req: AgentExecutionRequest) -> AgentExecutionResult:
        execution_order.append(req.task_key)
        assert "dev-frontend" in req.context_snapshot
        assert "dev-backend" in req.context_snapshot
        return AgentExecutionResult(
            schema_version=CONTRACT_SCHEMA_VERSION,
            execution_id=req.execution_id,
            workflow_id=req.workflow_id,
            task_id=req.task_id,
            attempt_number=req.attempt_number,
            agent_id=req.agent_id,
            status=AgentExecutionStatus.COMPLETED,
            summary="All deliverables verified.",
            output_payload={"verified": True},
            produced_artifacts=[],
            emitted_messages=[],
            completed_at=utc_now(),
        )

    adapter.register_handler("agt_research", research_handler)
    adapter.register_handler("agt_arch", arch_handler)
    adapter.register_handler("agt_dev", dev_handler)
    adapter.register_handler("agt_review", review_handler)

    event_mgr = EventManager()
    orchestrator = WorkflowOrchestrator(
        settings=test_settings,
        dispatcher=AdapterDispatcher(native=adapter),
        event_manager=event_mgr,
    )

    async with session_factory() as session:
        wf = await orchestrator.create_workflow(
            session,
            WorkflowCreateRequest(
                title="4-Agent E2E Mission",
                objective=(
                    "Execute research, architecture, parallel build with recovery, and review."
                ),
                execution_mode=ExecutionMode.RUNTIME,
                priority=Priority.HIGH,
                max_parallel_tasks=4,
                tasks=[
                    TaskCreateInput(
                        key="research",
                        title="Research",
                        description="Research domain",
                        required_capabilities=["research.analysis"],
                    ),
                    TaskCreateInput(
                        key="architecture",
                        title="Architecture",
                        description="Design architecture",
                        required_capabilities=["architecture.design"],
                    ),
                    TaskCreateInput(
                        key="dev-frontend",
                        title="Frontend Build",
                        description="Build UI",
                        required_capabilities=["coding.implementation"],
                    ),
                    TaskCreateInput(
                        key="dev-backend",
                        title="Backend Build",
                        description="Build API",
                        required_capabilities=["coding.implementation"],
                        retry_policy=RetryPolicy(
                            max_retries=2, backoff_seconds=0.0, allow_retry_side_effects=False
                        ),
                    ),
                    TaskCreateInput(
                        key="review",
                        title="Review",
                        description="Verify delivery",
                        required_capabilities=["review.verification"],
                    ),
                ],
                dependencies=[
                    DependencyCreateInput(
                        task_key="architecture",
                        depends_on_task_key="research",
                        dependency_type=DependencyType.ARTIFACT_BARRIER,
                        required_artifact_keys=["research-brief"],
                    ),
                    DependencyCreateInput(
                        task_key="dev-frontend",
                        depends_on_task_key="architecture",
                        dependency_type=DependencyType.ARTIFACT_BARRIER,
                        required_artifact_keys=["architecture-spec"],
                    ),
                    DependencyCreateInput(
                        task_key="dev-backend",
                        depends_on_task_key="architecture",
                        dependency_type=DependencyType.ARTIFACT_BARRIER,
                        required_artifact_keys=["architecture-spec"],
                    ),
                    DependencyCreateInput(
                        task_key="review",
                        depends_on_task_key="dev-frontend",
                    ),
                    DependencyCreateInput(
                        task_key="review",
                        depends_on_task_key="dev-backend",
                    ),
                ],
            ),
        )

    final_wf = await orchestrator.execute_workflow(session_factory, wf.id)
    assert final_wf.status == WorkflowStatus.COMPLETED
    assert observed_parallel is True
    assert backend_failed_once is True
    assert execution_order[0] == "research"
    assert execution_order[1] == "architecture"
    assert execution_order[-1] == "review"

    backend_task = next(t for t in final_wf.tasks if t.key == "dev-backend")
    assert backend_task.attempt_count == 2

    async with session_factory() as session:
        await CommunicationManager(event_mgr).send(
            session,
            workflow_id=wf.id,
            sender_agent_id="agt_review",
            recipient_agent_id="agt_dev",
            message_type=AgentMessageType.VERIFICATION_RESULT,
            subject="Mission Verified",
            content="Both parallel tracks passed review after safe retry.",
        )
        events = await event_mgr.list_events(session, wf.id)
        artifacts = await ArtifactManager(
            settings=test_settings, event_manager=event_mgr
        ).list_for_workflow(session, wf.id)

    event_types = [e.event_type for e in events]
    assert EventType.RECOVERY_TRIGGERED in event_types
    assert EventType.BARRIER_SATISFIED in event_types
    assert EventType.WORKFLOW_COMPLETED in event_types
    assert [e.sequence_number for e in events] == list(range(1, len(events) + 1))
    assert len(artifacts) >= 4
