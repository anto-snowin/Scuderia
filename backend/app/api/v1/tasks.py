from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import NotFoundError
from app.core.security import Principal, get_current_principal
from app.db.mappers import to_task
from app.db.models import TaskAttemptModel, TaskModel
from app.db.session import get_db_session
from app.orchestration.orchestrator import WorkflowOrchestrator
from app.schemas.api import TaskAssignRequest, TaskAttemptResponse, TaskCompleteRequest
from scuderia_contracts import Task

router = APIRouter(prefix="/tasks", tags=["tasks"])
orchestrator = WorkflowOrchestrator()


@router.get("", response_model=list[Task])
async def list_tasks(
    workflow_id: str | None = Query(default=None),
    session: AsyncSession = Depends(get_db_session),
    _principal: Principal = Depends(get_current_principal),
) -> list[Task]:
    stmt = select(TaskModel).order_by(TaskModel.created_at.asc())
    if workflow_id:
        stmt = stmt.where(TaskModel.workflow_id == workflow_id)
    rows = (await session.execute(stmt)).scalars().all()
    return [to_task(row) for row in rows]


@router.get("/{task_id}", response_model=Task)
async def get_task(
    task_id: str,
    session: AsyncSession = Depends(get_db_session),
    _principal: Principal = Depends(get_current_principal),
) -> Task:
    row = await session.get(TaskModel, task_id)
    if row is None:
        raise NotFoundError("Task", task_id)
    return to_task(row)


@router.post("/{task_id}/assign", response_model=Task)
async def assign_task(
    task_id: str,
    payload: TaskAssignRequest,
    session: AsyncSession = Depends(get_db_session),
    principal: Principal = Depends(get_current_principal),
) -> Task:
    row = await orchestrator.assign_task(
        session, task_id, payload.agent_id, assigned_by=principal.user_id
    )
    return to_task(row)


@router.post("/{task_id}/complete", response_model=Task)
async def complete_task(
    task_id: str,
    payload: TaskCompleteRequest,
    session: AsyncSession = Depends(get_db_session),
    _principal: Principal = Depends(get_current_principal),
) -> Task:
    row = await orchestrator.complete_task_manual(session, task_id, payload)
    return to_task(row)


@router.get("/{task_id}/attempts", response_model=list[TaskAttemptResponse])
async def list_task_attempts(
    task_id: str,
    session: AsyncSession = Depends(get_db_session),
    _principal: Principal = Depends(get_current_principal),
) -> list[TaskAttemptResponse]:
    rows = (
        (
            await session.execute(
                select(TaskAttemptModel)
                .where(TaskAttemptModel.task_id == task_id)
                .order_by(TaskAttemptModel.attempt_number.asc())
            )
        )
        .scalars()
        .all()
    )
    return [
        TaskAttemptResponse(
            id=r.id,
            workflow_id=r.workflow_id,
            task_id=r.task_id,
            agent_id=r.agent_id,
            attempt_number=r.attempt_number,
            status=r.status,
            idempotency_key=r.idempotency_key,
            summary=r.summary,
            output_payload=r.output_payload,
            error_json=r.error_json,
            duration_ms=r.duration_ms,
            started_at=r.started_at,
            completed_at=r.completed_at,
        )
        for r in rows
    ]
