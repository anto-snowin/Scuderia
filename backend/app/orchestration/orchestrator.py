from __future__ import annotations

import asyncio
import time
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker
from sqlalchemy.orm import selectinload

from app.adapters.registry import AdapterDispatcher
from app.core.config import Settings, get_settings
from app.core.exceptions import NotFoundError, ValidationDomainError
from app.db.base import new_id, utc_now
from app.db.mappers import to_agent_profile, to_workflow
from app.db.models import (
    AgentModel,
    ApprovalModel,
    AuditLogModel,
    TaskAssignmentModel,
    TaskAttemptModel,
    TaskDependencyModel,
    TaskModel,
    WorkflowModel,
)
from app.orchestration.conflict import ConflictResolver
from app.orchestration.dependencies import DependencyManager
from app.orchestration.matcher import CapabilityMatcher
from app.orchestration.recovery import RecoveryManager
from app.orchestration.scheduler import TaskScheduler
from app.orchestration.state_machine import ensure_task_transition, ensure_workflow_transition
from app.schemas.api import TaskCompleteRequest, WorkflowCreateRequest
from app.sync.artifacts import ArtifactManager
from app.sync.context import ContextManager
from app.sync.engine import SynchronizationEngine
from app.sync.events import EventManager
from scuderia_contracts import (
    CONTRACT_SCHEMA_VERSION,
    AgentExecutionRequest,
    AgentExecutionResult,
    AgentExecutionStatus,
    AgentStatus,
    ArtifactType,
    EventSeverity,
    EventSource,
    EventType,
    ScuderiaEvent,
    TaskStatus,
    Workflow,
    WorkflowStatus,
)


class WorkflowOrchestrator:
    def __init__(
        self,
        *,
        settings: Settings | None = None,
        dispatcher: AdapterDispatcher | None = None,
        event_manager: EventManager | None = None,
    ) -> None:
        self._settings = settings or get_settings()
        self._events = event_manager or EventManager()
        self._artifacts = ArtifactManager(settings=self._settings, event_manager=self._events)
        self._context = ContextManager(event_manager=self._events)
        self._sync = SynchronizationEngine(
            event_manager=self._events, artifact_manager=self._artifacts
        )
        self._deps = DependencyManager()
        self._matcher = CapabilityMatcher()
        self._scheduler = TaskScheduler()
        self._conflicts = ConflictResolver(event_manager=self._events)
        self._recovery = RecoveryManager()
        self._dispatcher = dispatcher or AdapterDispatcher()

    async def load_workflow_model(self, session: AsyncSession, workflow_id: str) -> WorkflowModel:
        stmt = (
            select(WorkflowModel)
            .options(selectinload(WorkflowModel.tasks), selectinload(WorkflowModel.dependencies))
            .where(WorkflowModel.id == workflow_id)
        )
        wf = (await session.execute(stmt)).scalar_one_or_none()
        if wf is None:
            raise NotFoundError("Workflow", workflow_id)
        return wf

    async def create_workflow(
        self,
        session: AsyncSession,
        payload: WorkflowCreateRequest,
        *,
        actor_id: str = "operator",
    ) -> Workflow:
        task_keys = [t.key for t in payload.tasks]
        edges = [(d.depends_on_task_key, d.task_key) for d in payload.dependencies]
        # Validate DAG acyclicity & references before touching DB.
        self._deps.validate_and_sort(task_keys, edges)

        workflow_id = new_id("wf")
        wf = WorkflowModel(
            id=workflow_id,
            title=payload.title,
            objective=payload.objective,
            requirements=payload.requirements,
            execution_mode=payload.execution_mode.value,
            status=WorkflowStatus.CREATED.value,
            priority=payload.priority.value,
            max_parallel_tasks=payload.max_parallel_tasks,
            created_by=actor_id,
            created_at=utc_now(),
            updated_at=utc_now(),
        )
        session.add(wf)

        key_to_task_id: dict[str, str] = {}
        for t_in in payload.tasks:
            task_id = new_id("task")
            key_to_task_id[t_in.key] = task_id
            retry = t_in.retry_policy
            task = TaskModel(
                id=task_id,
                workflow_id=workflow_id,
                key=t_in.key,
                title=t_in.title,
                description=t_in.description,
                status=TaskStatus.CREATED.value,
                priority=t_in.priority.value,
                required_capabilities=t_in.required_capabilities,
                preferred_agent_id=t_in.preferred_agent_id,
                execution_mode=(t_in.execution_mode or payload.execution_mode).value,
                input_payload=t_in.input_payload,
                expected_outputs=t_in.expected_outputs,
                side_effecting=t_in.side_effecting,
                idempotency_key=t_in.idempotency_key,
                requires_approval=t_in.requires_approval,
                max_retries=(
                    retry.max_retries if retry is not None else self._settings.max_task_retries
                ),
                backoff_seconds=retry.backoff_seconds if retry is not None else 1.0,
                allow_retry_side_effects=(
                    retry.allow_retry_side_effects if retry is not None else False
                ),
                timeout_seconds=t_in.timeout_seconds or self._settings.task_timeout_seconds,
                attempt_count=0,
                created_at=utc_now(),
                updated_at=utc_now(),
            )
            session.add(task)

        # Flush workflow and task rows before inserting dependencies so FK constraints hold.
        await session.flush()

        for dep_in in payload.dependencies:
            dep = TaskDependencyModel(
                id=new_id("dep"),
                workflow_id=workflow_id,
                task_id=key_to_task_id[dep_in.task_key],
                depends_on_task_id=key_to_task_id[dep_in.depends_on_task_key],
                dependency_type=dep_in.dependency_type.value,
                required_artifact_keys=dep_in.required_artifact_keys,
                condition=dep_in.condition.value,
                created_at=utc_now(),
            )
            session.add(dep)

        session.add(
            AuditLogModel(
                id=new_id("aud"),
                actor_id=actor_id,
                action="workflow.created",
                resource_type="workflow",
                resource_id=workflow_id,
                details={"title": payload.title, "task_count": len(payload.tasks)},
            )
        )
        await session.flush()

        pending_events: list[ScuderiaEvent] = []
        await self._events.record(
            session,
            workflow_id=workflow_id,
            event_type=EventType.WORKFLOW_CREATED,
            source=EventSource.ORCHESTRATOR,
            payload={"title": payload.title, "task_count": len(payload.tasks)},
            broadcast_after_commit=pending_events,
        )
        await self._context.append_update(
            session,
            workflow_id=workflow_id,
            patch={"objective": payload.objective, "requirements": payload.requirements},
            broadcast_after_commit=pending_events,
        )
        await self._sync.promote_ready_tasks(
            session,
            workflow_id,
            broadcast_after_commit=pending_events,  # type: ignore[arg-type]
        )

        ensure_workflow_transition(WorkflowStatus.CREATED, WorkflowStatus.READY)
        wf.status = WorkflowStatus.READY.value
        await self._events.record(
            session,
            workflow_id=workflow_id,
            event_type=EventType.WORKFLOW_PLANNED,
            source=EventSource.ORCHESTRATOR,
            payload={"status": WorkflowStatus.READY.value},
            broadcast_after_commit=pending_events,
        )

        await session.commit()
        self._events.publish_many(pending_events)
        refreshed = await self.load_workflow_model(session, workflow_id)
        return to_workflow(refreshed)

    async def transition_workflow(
        self,
        session: AsyncSession,
        workflow_id: str,
        target: WorkflowStatus,
        *,
        event_type: EventType,
        actor_id: str = "operator",
    ) -> Workflow:
        wf = await self.load_workflow_model(session, workflow_id)
        ensure_workflow_transition(WorkflowStatus(wf.status), target)
        wf.status = target.value
        wf.updated_at = utc_now()
        if target == WorkflowStatus.RUNNING and wf.started_at is None:
            wf.started_at = utc_now()
        if target in (WorkflowStatus.COMPLETED, WorkflowStatus.CANCELLED, WorkflowStatus.FAILED):
            wf.completed_at = utc_now()

        if target == WorkflowStatus.CANCELLED:
            for task in wf.tasks:
                if task.status not in (
                    TaskStatus.COMPLETED.value,
                    TaskStatus.VERIFIED.value,
                    TaskStatus.CANCELLED.value,
                ):
                    task.status = TaskStatus.CANCELLED.value

        pending_events: list[ScuderiaEvent] = []
        await self._events.record(
            session,
            workflow_id=workflow_id,
            event_type=event_type,
            source=EventSource.USER,
            payload={"actor_id": actor_id, "status": target.value},
            broadcast_after_commit=pending_events,
        )
        await session.commit()
        self._events.publish_many(pending_events)
        refreshed = await self.load_workflow_model(session, workflow_id)
        return to_workflow(refreshed)

    async def assign_task(
        self,
        session: AsyncSession,
        task_id: str,
        agent_id: str,
        *,
        assigned_by: str = "operator",
    ) -> TaskModel:
        task = await session.get(TaskModel, task_id)
        if task is None:
            raise NotFoundError("Task", task_id)
        agent = await session.get(AgentModel, agent_id)
        if agent is None:
            raise NotFoundError("Agent", agent_id)
        if not agent.enabled:
            raise ValidationDomainError(f"Agent '{agent_id}' is disabled.")

        ensure_task_transition(TaskStatus(task.status), TaskStatus.ASSIGNED)
        # Deactivate any prior active assignment for this task to prevent duplicates.
        existing = (
            (
                await session.execute(
                    select(TaskAssignmentModel).where(
                        TaskAssignmentModel.task_id == task_id,
                        TaskAssignmentModel.active.is_(True),
                    )
                )
            )
            .scalars()
            .all()
        )
        for prev in existing:
            prev.active = False
            prev.released_at = utc_now()

        task.assigned_agent_id = agent_id
        task.status = TaskStatus.ASSIGNED.value
        session.add(
            TaskAssignmentModel(
                id=new_id("asgn"),
                workflow_id=task.workflow_id,
                task_id=task_id,
                agent_id=agent_id,
                active=True,
                assigned_by=assigned_by,
                assigned_at=utc_now(),
            )
        )
        pending_events: list[ScuderiaEvent] = []
        await self._events.record(
            session,
            workflow_id=task.workflow_id,
            task_id=task.id,
            agent_id=agent_id,
            event_type=EventType.TASK_ASSIGNED,
            source=EventSource.SCHEDULER,
            payload={"task_key": task.key, "assigned_by": assigned_by},
            broadcast_after_commit=pending_events,
        )
        await session.commit()
        self._events.publish_many(pending_events)
        return task

    async def complete_task_manual(
        self,
        session: AsyncSession,
        task_id: str,
        payload: TaskCompleteRequest,
    ) -> TaskModel:
        task = await session.get(TaskModel, task_id)
        if task is None:
            raise NotFoundError("Task", task_id)

        target_status = TaskStatus(payload.status)
        if task.status == TaskStatus.READY.value:
            task.status = TaskStatus.RUNNING.value
        if task.status == TaskStatus.ASSIGNED.value:
            task.status = TaskStatus.RUNNING.value
        ensure_task_transition(TaskStatus(task.status), target_status)

        pending_events: list[ScuderiaEvent] = []
        task.status = target_status.value
        task.output_payload = payload.output_payload
        task.completed_at = utc_now()
        if payload.status == "FAILED":
            task.error_json = {
                "code": payload.error_code or "TASK_FAILED",
                "message": payload.error_message or payload.summary,
                "retryable": payload.retryable,
            }

        # Release active assignment
        active_assigns = (
            (
                await session.execute(
                    select(TaskAssignmentModel).where(
                        TaskAssignmentModel.task_id == task.id,
                        TaskAssignmentModel.active.is_(True),
                    )
                )
            )
            .scalars()
            .all()
        )
        for asgn in active_assigns:
            asgn.active = False
            asgn.released_at = utc_now()

        # Store artifacts
        for art_in in payload.artifacts:
            await self._artifacts.store(
                session,
                workflow_id=task.workflow_id,
                task_id=task.id,
                produced_by_agent_id=task.assigned_agent_id or "operator",
                key=art_in.key,
                name=art_in.name,
                artifact_type=art_in.artifact_type,
                mime_type=art_in.mime_type,
                content=art_in.content,
                metadata=art_in.metadata,
                broadcast_after_commit=pending_events,
            )

        ev_type = (
            EventType.TASK_VERIFIED
            if target_status == TaskStatus.VERIFIED
            else EventType.TASK_COMPLETED
            if target_status == TaskStatus.COMPLETED
            else EventType.TASK_FAILED
        )
        await self._events.record(
            session,
            workflow_id=task.workflow_id,
            task_id=task.id,
            agent_id=task.assigned_agent_id,
            event_type=ev_type,
            severity=EventSeverity.ERROR
            if target_status == TaskStatus.FAILED
            else EventSeverity.INFO,
            source=EventSource.ORCHESTRATOR,
            payload={"task_key": task.key, "summary": payload.summary},
            broadcast_after_commit=pending_events,
        )

        if target_status in (TaskStatus.COMPLETED, TaskStatus.VERIFIED):
            await self._context.append_update(
                session,
                workflow_id=task.workflow_id,
                patch={task.key: payload.output_payload},
                updated_by_task_id=task.id,
                broadcast_after_commit=pending_events,
            )
            await self._conflicts.detect_artifact_conflicts(
                session,
                task.workflow_id,
                broadcast_after_commit=pending_events,  # type: ignore[arg-type]
            )
            await self._sync.promote_ready_tasks(
                session,
                task.workflow_id,
                broadcast_after_commit=pending_events,  # type: ignore[arg-type]
            )

        await self._finalize_workflow_if_terminal(
            session, task.workflow_id, pending_events=pending_events
        )
        await session.commit()
        self._events.publish_many(pending_events)
        return task

    async def _finalize_workflow_if_terminal(
        self,
        session: AsyncSession,
        workflow_id: str,
        *,
        pending_events: list[ScuderiaEvent],
    ) -> None:
        wf = await self.load_workflow_model(session, workflow_id)
        if wf.status in (
            WorkflowStatus.COMPLETED.value,
            WorkflowStatus.CANCELLED.value,
            WorkflowStatus.PAUSED.value,
        ):
            return
        statuses = [TaskStatus(t.status) for t in wf.tasks]
        if all(s in (TaskStatus.COMPLETED, TaskStatus.VERIFIED) for s in statuses):
            wf.status = WorkflowStatus.COMPLETED.value
            wf.completed_at = utc_now()
            wf.final_output = {
                t.key: t.output_payload for t in wf.tasks if t.output_payload is not None
            }
            await self._events.record(
                session,
                workflow_id=workflow_id,
                event_type=EventType.WORKFLOW_COMPLETED,
                source=EventSource.ORCHESTRATOR,
                payload={"task_count": len(wf.tasks)},
                broadcast_after_commit=pending_events,
            )
        elif any(s == TaskStatus.FAILED for s in statuses) and not any(
            s in (TaskStatus.RUNNING, TaskStatus.ASSIGNED, TaskStatus.RETRYING, TaskStatus.READY)
            for s in statuses
        ):
            wf.status = WorkflowStatus.FAILED.value
            wf.completed_at = utc_now()
            failed_keys = [t.key for t in wf.tasks if t.status == TaskStatus.FAILED.value]
            wf.error_summary = f"Workflow failed on task(s): {', '.join(failed_keys)}"
            await self._events.record(
                session,
                workflow_id=workflow_id,
                event_type=EventType.WORKFLOW_FAILED,
                severity=EventSeverity.ERROR,
                source=EventSource.ORCHESTRATOR,
                payload={"failed_tasks": failed_keys},
                broadcast_after_commit=pending_events,
            )

    async def execute_workflow(
        self,
        session_factory: async_sessionmaker[AsyncSession],
        workflow_id: str,
    ) -> Workflow:
        """Execute all runnable DAG waves concurrently with safe recovery and barriers."""
        async with session_factory() as session:
            wf = await self.load_workflow_model(session, workflow_id)
            ensure_workflow_transition(WorkflowStatus(wf.status), WorkflowStatus.RUNNING)
            wf.status = WorkflowStatus.RUNNING.value
            wf.started_at = wf.started_at or utc_now()
            pending_events: list[ScuderiaEvent] = []
            await self._events.record(
                session,
                workflow_id=workflow_id,
                event_type=EventType.WORKFLOW_STARTED,
                source=EventSource.ORCHESTRATOR,
                payload={"execution_mode": wf.execution_mode},
                broadcast_after_commit=pending_events,
            )
            await self._sync.promote_ready_tasks(
                session,
                workflow_id,
                broadcast_after_commit=pending_events,  # type: ignore[arg-type]
            )
            await session.commit()
            self._events.publish_many(pending_events)

        excluded_agents_per_task: dict[str, set[str]] = {}

        while True:
            async with session_factory() as session:
                wf = await self.load_workflow_model(session, workflow_id)
                if wf.status in (
                    WorkflowStatus.PAUSED.value,
                    WorkflowStatus.CANCELLED.value,
                    WorkflowStatus.COMPLETED.value,
                    WorkflowStatus.FAILED.value,
                    WorkflowStatus.WAITING_FOR_APPROVAL.value,
                ):
                    return to_workflow(wf)

                pending_events = []
                batch = self._scheduler.select_batch(
                    wf.tasks, max_parallel_tasks=wf.max_parallel_tasks
                )
                if not batch:
                    await self._finalize_workflow_if_terminal(
                        session, workflow_id, pending_events=pending_events
                    )
                    await session.commit()
                    self._events.publish_many(pending_events)
                    refreshed = await self.load_workflow_model(session, workflow_id)
                    return to_workflow(refreshed)

                # Reserve tasks & match agents before dispatching concurrently
                dispatch_items: list[tuple[str, str, AgentExecutionRequest, Any]] = []
                approval_needed = False

                for task in batch:
                    if task.requires_approval:
                        existing_app = (
                            await session.execute(
                                select(ApprovalModel).where(
                                    ApprovalModel.workflow_id == workflow_id,
                                    ApprovalModel.task_id == task.id,
                                )
                            )
                        ).scalar_one_or_none()
                        if existing_app is None:
                            app_row = ApprovalModel(
                                id=new_id("apr"),
                                workflow_id=workflow_id,
                                task_id=task.id,
                                reason=f"Task '{task.title}' requires human approval.",
                                status="pending",
                                requested_by="orchestrator",
                                requested_at=utc_now(),
                            )
                            session.add(app_row)
                            await self._events.record(
                                session,
                                workflow_id=workflow_id,
                                task_id=task.id,
                                event_type=EventType.APPROVAL_REQUESTED,
                                severity=EventSeverity.WARNING,
                                source=EventSource.SECURITY,
                                payload={"approval_id": app_row.id, "task_key": task.key},
                                broadcast_after_commit=pending_events,
                            )
                            approval_needed = True
                            continue
                        if existing_app.status != "approved":
                            approval_needed = True
                            continue

                    agent_model = await self._matcher.select_agent(
                        session,
                        task,
                        exclude_agent_ids=excluded_agents_per_task.get(task.id),
                    )
                    if agent_model is None:
                        # Retry once without exclusion if no alternate agent exists
                        agent_model = await self._matcher.select_agent(session, task)
                    if agent_model is None:
                        task.status = TaskStatus.FAILED.value
                        task.error_json = {
                            "code": "NO_CAPABLE_AGENT",
                            "message": (
                                f"No enabled autonomous agent satisfies capabilities "
                                f"{task.required_capabilities}."
                            ),
                            "retryable": False,
                        }
                        await self._events.record(
                            session,
                            workflow_id=workflow_id,
                            task_id=task.id,
                            event_type=EventType.TASK_FAILED,
                            severity=EventSeverity.ERROR,
                            source=EventSource.SCHEDULER,
                            payload={"task_key": task.key, "code": "NO_CAPABLE_AGENT"},
                            broadcast_after_commit=pending_events,
                        )
                        continue

                    attempt_number = task.attempt_count + 1
                    task.attempt_count = attempt_number
                    task.assigned_agent_id = agent_model.id
                    task.status = TaskStatus.RUNNING.value
                    task.started_at = task.started_at or utc_now()
                    agent_model.status = AgentStatus.RUNNING.value
                    agent_model.last_active_at = utc_now()

                    idem_key = (
                        task.idempotency_key or f"{workflow_id}:{task.id}:attempt:{attempt_number}"
                    )
                    assignment = TaskAssignmentModel(
                        id=new_id("asgn"),
                        workflow_id=workflow_id,
                        task_id=task.id,
                        agent_id=agent_model.id,
                        active=True,
                        assigned_by="scheduler",
                        assigned_at=utc_now(),
                    )
                    attempt = TaskAttemptModel(
                        id=new_id("att"),
                        workflow_id=workflow_id,
                        task_id=task.id,
                        agent_id=agent_model.id,
                        attempt_number=attempt_number,
                        status="RUNNING",
                        idempotency_key=idem_key,
                        started_at=utc_now(),
                    )
                    session.add(assignment)
                    session.add(attempt)

                    await self._events.record(
                        session,
                        workflow_id=workflow_id,
                        task_id=task.id,
                        agent_id=agent_model.id,
                        event_type=EventType.TASK_STARTED,
                        source=EventSource.SCHEDULER,
                        payload={"task_key": task.key, "attempt_number": attempt_number},
                        broadcast_after_commit=pending_events,
                    )

                    ctx_data = await self._context.latest_data(session, workflow_id)
                    input_artifacts = await self._artifacts.list_for_workflow(session, workflow_id)
                    agent_profile = to_agent_profile(agent_model)

                    req = AgentExecutionRequest(
                        schema_version=CONTRACT_SCHEMA_VERSION,
                        execution_id=new_id("exec"),
                        workflow_id=workflow_id,
                        task_id=task.id,
                        attempt_number=attempt_number,
                        agent_id=agent_model.id,
                        task_key=task.key,
                        objective=wf.objective,
                        instructions=task.description,
                        required_capabilities=list(task.required_capabilities),
                        input_payload=dict(task.input_payload or {}),
                        context_snapshot=ctx_data,
                        input_artifacts=input_artifacts,
                        idempotency_key=idem_key,
                        timeout_seconds=task.timeout_seconds,
                    )
                    dispatch_items.append((task.id, attempt.id, req, agent_profile))

                if approval_needed and not dispatch_items:
                    wf.status = WorkflowStatus.WAITING_FOR_APPROVAL.value
                    await self._events.record(
                        session,
                        workflow_id=workflow_id,
                        event_type=EventType.WORKFLOW_WAITING_APPROVAL,
                        severity=EventSeverity.WARNING,
                        source=EventSource.SECURITY,
                        payload={},
                        broadcast_after_commit=pending_events,
                    )

                await session.commit()
                self._events.publish_many(pending_events)

                if not dispatch_items:
                    continue

            # Dispatch ready wave concurrently outside DB transaction
            async def _run_one(
                agent_prof: Any, req: AgentExecutionRequest
            ) -> tuple[AgentExecutionResult, int]:
                started = time.perf_counter()
                try:
                    res = await asyncio.wait_for(
                        self._dispatcher.dispatch(agent_prof, req),
                        timeout=req.timeout_seconds,
                    )
                except TimeoutError:
                    from scuderia_contracts import ContractError

                    res = AgentExecutionResult(
                        schema_version=CONTRACT_SCHEMA_VERSION,
                        execution_id=req.execution_id,
                        workflow_id=req.workflow_id,
                        task_id=req.task_id,
                        attempt_number=req.attempt_number,
                        agent_id=req.agent_id,
                        status=AgentExecutionStatus.FAILED,
                        summary=f"Task timed out after {req.timeout_seconds}s.",
                        output_payload={},
                        produced_artifacts=[],
                        emitted_messages=[],
                        error=ContractError(
                            code="TASK_TIMEOUT",
                            message=f"Execution timed out after {req.timeout_seconds}s.",
                            retryable=True,
                        ),
                        completed_at=utc_now(),
                    )
                duration_ms = int((time.perf_counter() - started) * 1000)
                return res, duration_ms

            results = await asyncio.gather(
                *[_run_one(agent_prof, req) for _, _, req, agent_prof in dispatch_items]
            )

            # Persist wave outcomes atomically
            async with session_factory() as session:
                pending_events = []
                for (task_id, attempt_id, req, _), (exec_res, duration_ms) in zip(
                    dispatch_items, results, strict=True
                ):
                    task_row = await session.get(TaskModel, task_id)
                    attempt_row = await session.get(TaskAttemptModel, attempt_id)
                    agent_row = await session.get(AgentModel, req.agent_id)
                    if task_row is None or attempt_row is None:
                        continue
                    task = task_row
                    attempt = attempt_row

                    attempt.completed_at = utc_now()
                    attempt.duration_ms = duration_ms
                    attempt.summary = exec_res.summary
                    attempt.output_payload = exec_res.output_payload

                    # Release assignment
                    active_assigns = (
                        (
                            await session.execute(
                                select(TaskAssignmentModel).where(
                                    TaskAssignmentModel.task_id == task_id,
                                    TaskAssignmentModel.active.is_(True),
                                )
                            )
                        )
                        .scalars()
                        .all()
                    )
                    for asgn in active_assigns:
                        asgn.active = False
                        asgn.released_at = utc_now()

                    if exec_res.status == AgentExecutionStatus.COMPLETED:
                        attempt.status = "COMPLETED"
                        task.status = TaskStatus.COMPLETED.value
                        task.output_payload = exec_res.output_payload
                        task.completed_at = utc_now()
                        task.error_json = None
                        if agent_row is not None:
                            agent_row.status = AgentStatus.AVAILABLE.value
                            agent_row.last_active_at = utc_now()

                        for art in exec_res.produced_artifacts:
                            preview_content = art.inline_preview or ""
                            await self._artifacts.store(
                                session,
                                workflow_id=workflow_id,
                                task_id=task.id,
                                produced_by_agent_id=req.agent_id,
                                key=art.key,
                                name=art.name,
                                artifact_type=ArtifactType(art.artifact_type),
                                mime_type=art.mime_type,
                                content=preview_content,
                                metadata=art.metadata,
                                broadcast_after_commit=pending_events,
                            )

                        await self._events.record(
                            session,
                            workflow_id=workflow_id,
                            task_id=task.id,
                            agent_id=req.agent_id,
                            event_type=EventType.TASK_COMPLETED,
                            source=EventSource.ADAPTER,
                            payload={
                                "task_key": task.key,
                                "attempt_number": req.attempt_number,
                                "duration_ms": duration_ms,
                            },
                            broadcast_after_commit=pending_events,
                        )
                        await self._context.append_update(
                            session,
                            workflow_id=workflow_id,
                            patch={task.key: exec_res.output_payload},
                            updated_by_task_id=task.id,
                            broadcast_after_commit=pending_events,
                        )
                    else:
                        attempt.status = "FAILED"
                        err = exec_res.error
                        attempt.error_json = err.model_dump() if err else None
                        retryable = bool(err.retryable) if err else False
                        if agent_row is not None:
                            agent_row.status = AgentStatus.AVAILABLE.value

                        decision = self._recovery.evaluate_failure(
                            task,
                            retryable_error=retryable,
                            failed_agent_id=req.agent_id,
                        )
                        task.error_json = (
                            {
                                "code": err.code,
                                "message": err.message,
                                "retryable": err.retryable,
                            }
                            if err
                            else {
                                "code": "TASK_FAILED",
                                "message": exec_res.summary,
                                "retryable": False,
                            }
                        )

                        if decision.should_retry:
                            if decision.reassign:
                                excluded_agents_per_task.setdefault(task.id, set()).add(
                                    req.agent_id
                                )
                            task.status = TaskStatus.RETRYING.value
                            await self._events.record(
                                session,
                                workflow_id=workflow_id,
                                task_id=task.id,
                                agent_id=req.agent_id,
                                event_type=EventType.RECOVERY_TRIGGERED,
                                severity=EventSeverity.WARNING,
                                source=EventSource.RECOVERY,
                                payload={
                                    "task_key": task.key,
                                    "reason": decision.reason,
                                    "backoff_seconds": decision.backoff_seconds,
                                },
                                broadcast_after_commit=pending_events,
                            )
                            task.status = TaskStatus.READY.value
                            await self._events.record(
                                session,
                                workflow_id=workflow_id,
                                task_id=task.id,
                                event_type=EventType.TASK_RETRYING,
                                severity=EventSeverity.WARNING,
                                source=EventSource.RECOVERY,
                                payload={"task_key": task.key},
                                broadcast_after_commit=pending_events,
                            )
                        else:
                            task.status = TaskStatus.FAILED.value
                            await self._events.record(
                                session,
                                workflow_id=workflow_id,
                                task_id=task.id,
                                agent_id=req.agent_id,
                                event_type=EventType.TASK_FAILED,
                                severity=EventSeverity.ERROR,
                                source=EventSource.ADAPTER,
                                payload={"task_key": task.key, "reason": decision.reason},
                                broadcast_after_commit=pending_events,
                            )

                await self._conflicts.detect_artifact_conflicts(
                    session,
                    workflow_id,
                    broadcast_after_commit=pending_events,  # type: ignore[arg-type]
                )
                await self._sync.promote_ready_tasks(
                    session,
                    workflow_id,
                    broadcast_after_commit=pending_events,  # type: ignore[arg-type]
                )
                await self._finalize_workflow_if_terminal(
                    session, workflow_id, pending_events=pending_events
                )
                await session.commit()
                self._events.publish_many(pending_events)
