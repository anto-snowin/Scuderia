from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import ApprovalModel, TaskDependencyModel, TaskModel
from app.sync.artifacts import ArtifactManager
from app.sync.events import EventManager
from scuderia_contracts import (
    DependencyCondition,
    DependencyType,
    EventSource,
    EventType,
    TaskStatus,
)


class SynchronizationEngine:
    """Evaluates dependency, artifact, and approval execution barriers transactionally."""

    def __init__(
        self,
        *,
        event_manager: EventManager | None = None,
        artifact_manager: ArtifactManager | None = None,
    ) -> None:
        self._events = event_manager or EventManager()
        self._artifacts = artifact_manager or ArtifactManager(event_manager=self._events)

    async def promote_ready_tasks(
        self,
        session: AsyncSession,
        workflow_id: str,
        *,
        broadcast_after_commit: list[object] | None = None,
    ) -> list[TaskModel]:
        tasks = (
            (await session.execute(select(TaskModel).where(TaskModel.workflow_id == workflow_id)))
            .scalars()
            .all()
        )
        deps = (
            (
                await session.execute(
                    select(TaskDependencyModel).where(
                        TaskDependencyModel.workflow_id == workflow_id
                    )
                )
            )
            .scalars()
            .all()
        )
        approvals = (
            (
                await session.execute(
                    select(ApprovalModel).where(ApprovalModel.workflow_id == workflow_id)
                )
            )
            .scalars()
            .all()
        )

        task_map = {t.id: t for t in tasks}
        available_artifacts = await self._artifacts.available_keys(session, workflow_id)
        approved_tasks = {a.task_id for a in approvals if a.status == "approved" and a.task_id}

        incoming: dict[str, list[TaskDependencyModel]] = {t.id: [] for t in tasks}
        for dep in deps:
            incoming.setdefault(dep.task_id, []).append(dep)

        newly_ready: list[TaskModel] = []
        for task in tasks:
            if task.status not in (TaskStatus.CREATED.value, TaskStatus.BLOCKED.value):
                continue

            prereqs = incoming.get(task.id, [])
            barrier_ok = True
            for dep in prereqs:
                upstream = task_map.get(dep.depends_on_task_id)
                if upstream is None:
                    barrier_ok = False
                    break
                if dep.condition == DependencyCondition.VERIFIED_ONLY.value:
                    if upstream.status != TaskStatus.VERIFIED.value:
                        barrier_ok = False
                        break
                elif upstream.status not in (TaskStatus.COMPLETED.value, TaskStatus.VERIFIED.value):
                    barrier_ok = False
                    break

                if dep.dependency_type == DependencyType.ARTIFACT_BARRIER.value:
                    missing = [
                        key
                        for key in (dep.required_artifact_keys or [])
                        if key not in available_artifacts
                    ]
                    if missing:
                        barrier_ok = False
                        break

                if (
                    dep.dependency_type == DependencyType.APPROVAL_GATE.value
                    and task.id not in approved_tasks
                ):
                    barrier_ok = False
                    break

            if barrier_ok:
                was_blocked = task.status == TaskStatus.BLOCKED.value
                task.status = TaskStatus.READY.value
                if was_blocked and prereqs:
                    await self._events.record(
                        session,
                        workflow_id=workflow_id,
                        task_id=task.id,
                        event_type=EventType.BARRIER_SATISFIED,
                        source=EventSource.SYNC_ENGINE,
                        payload={"task_key": task.key, "dependency_count": len(prereqs)},
                        broadcast_after_commit=broadcast_after_commit,  # type: ignore[arg-type]
                    )
                await self._events.record(
                    session,
                    workflow_id=workflow_id,
                    task_id=task.id,
                    event_type=EventType.TASK_READY,
                    source=EventSource.SYNC_ENGINE,
                    payload={"task_key": task.key},
                    broadcast_after_commit=broadcast_after_commit,  # type: ignore[arg-type]
                )
                newly_ready.append(task)
            elif task.status == TaskStatus.CREATED.value:
                task.status = TaskStatus.BLOCKED.value
                await self._events.record(
                    session,
                    workflow_id=workflow_id,
                    task_id=task.id,
                    event_type=EventType.TASK_BLOCKED,
                    source=EventSource.SYNC_ENGINE,
                    payload={"task_key": task.key},
                    broadcast_after_commit=broadcast_after_commit,  # type: ignore[arg-type]
                )

        await session.flush()
        return newly_ready
