from __future__ import annotations

from fastapi import APIRouter, Depends, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.exceptions import NotFoundError
from app.core.security import Principal, get_current_principal
from app.db.base import utc_now
from app.db.mappers import to_workflow
from app.db.models import ApprovalModel, WorkflowModel
from app.db.session import get_db_session, get_session_factory
from app.orchestration.orchestrator import WorkflowOrchestrator
from app.schemas.api import ApprovalDecisionRequest, ApprovalResponse, WorkflowCreateRequest
from app.sync.artifacts import ArtifactManager
from scuderia_contracts import (
    Artifact,
    EventSource,
    EventType,
    ScuderiaEvent,
    Workflow,
    WorkflowStatus,
)

router = APIRouter(tags=["workflows"])
orchestrator = WorkflowOrchestrator()


@router.post("/workflows", response_model=Workflow, status_code=status.HTTP_201_CREATED)
async def create_workflow(
    payload: WorkflowCreateRequest,
    session: AsyncSession = Depends(get_db_session),
    principal: Principal = Depends(get_current_principal),
) -> Workflow:
    return await orchestrator.create_workflow(session, payload, actor_id=principal.user_id)


@router.get("/workflows", response_model=list[Workflow])
async def list_workflows(
    session: AsyncSession = Depends(get_db_session),
    _principal: Principal = Depends(get_current_principal),
) -> list[Workflow]:
    rows = (
        (
            await session.execute(
                select(WorkflowModel)
                .options(
                    selectinload(WorkflowModel.tasks), selectinload(WorkflowModel.dependencies)
                )
                .order_by(WorkflowModel.created_at.desc())
            )
        )
        .scalars()
        .all()
    )
    return [to_workflow(row) for row in rows]


@router.get("/workflows/{workflow_id}", response_model=Workflow)
async def get_workflow(
    workflow_id: str,
    session: AsyncSession = Depends(get_db_session),
    _principal: Principal = Depends(get_current_principal),
) -> Workflow:
    wf = await orchestrator.load_workflow_model(session, workflow_id)
    return to_workflow(wf)


@router.post("/workflows/{workflow_id}/execute", response_model=Workflow)
async def execute_workflow(
    workflow_id: str,
    _principal: Principal = Depends(get_current_principal),
) -> Workflow:
    return await orchestrator.execute_workflow(get_session_factory(), workflow_id)


@router.post("/workflows/{workflow_id}/pause", response_model=Workflow)
async def pause_workflow(
    workflow_id: str,
    session: AsyncSession = Depends(get_db_session),
    principal: Principal = Depends(get_current_principal),
) -> Workflow:
    return await orchestrator.transition_workflow(
        session,
        workflow_id,
        WorkflowStatus.PAUSED,
        event_type=EventType.WORKFLOW_PAUSED,
        actor_id=principal.user_id,
    )


@router.post("/workflows/{workflow_id}/resume", response_model=Workflow)
async def resume_workflow(
    workflow_id: str,
    session: AsyncSession = Depends(get_db_session),
    principal: Principal = Depends(get_current_principal),
) -> Workflow:
    return await orchestrator.transition_workflow(
        session,
        workflow_id,
        WorkflowStatus.RUNNING,
        event_type=EventType.WORKFLOW_RESUMED,
        actor_id=principal.user_id,
    )


@router.post("/workflows/{workflow_id}/cancel", response_model=Workflow)
async def cancel_workflow(
    workflow_id: str,
    session: AsyncSession = Depends(get_db_session),
    principal: Principal = Depends(get_current_principal),
) -> Workflow:
    return await orchestrator.transition_workflow(
        session,
        workflow_id,
        WorkflowStatus.CANCELLED,
        event_type=EventType.WORKFLOW_CANCELLED,
        actor_id=principal.user_id,
    )


@router.get("/workflows/{workflow_id}/artifacts", response_model=list[Artifact])
async def list_workflow_artifacts(
    workflow_id: str,
    session: AsyncSession = Depends(get_db_session),
    _principal: Principal = Depends(get_current_principal),
) -> list[Artifact]:
    await orchestrator.load_workflow_model(session, workflow_id)
    return await ArtifactManager().list_for_workflow(session, workflow_id)


@router.get("/workflows/{workflow_id}/approvals", response_model=list[ApprovalResponse])
async def list_workflow_approvals(
    workflow_id: str,
    session: AsyncSession = Depends(get_db_session),
    _principal: Principal = Depends(get_current_principal),
) -> list[ApprovalResponse]:
    rows = (
        (
            await session.execute(
                select(ApprovalModel)
                .where(ApprovalModel.workflow_id == workflow_id)
                .order_by(ApprovalModel.requested_at.desc())
            )
        )
        .scalars()
        .all()
    )
    return [
        ApprovalResponse(
            id=r.id,
            workflow_id=r.workflow_id,
            task_id=r.task_id,
            reason=r.reason,
            status=r.status,
            requested_by=r.requested_by,
            decided_by=r.decided_by,
            decision_note=r.decision_note,
            requested_at=r.requested_at,
            decided_at=r.decided_at,
        )
        for r in rows
    ]


@router.post("/approvals/{approval_id}/decide", response_model=ApprovalResponse)
async def decide_approval(
    approval_id: str,
    payload: ApprovalDecisionRequest,
    session: AsyncSession = Depends(get_db_session),
    principal: Principal = Depends(get_current_principal),
) -> ApprovalResponse:
    row = await session.get(ApprovalModel, approval_id)
    if row is None:
        raise NotFoundError("Approval", approval_id)
    row.status = payload.decision
    row.decided_by = principal.user_id
    row.decision_note = payload.note
    row.decided_at = utc_now()

    wf = await session.get(WorkflowModel, row.workflow_id)
    if wf is not None and wf.status == WorkflowStatus.WAITING_FOR_APPROVAL.value:
        wf.status = (
            WorkflowStatus.READY.value
            if payload.decision == "approved"
            else WorkflowStatus.FAILED.value
        )

    pending_events: list[ScuderiaEvent] = []
    from app.sync.events import EventManager

    mgr = EventManager()
    await mgr.record(
        session,
        workflow_id=row.workflow_id,
        task_id=row.task_id,
        event_type=EventType.APPROVAL_DECIDED,
        source=EventSource.USER,
        payload={"approval_id": approval_id, "decision": payload.decision},
        broadcast_after_commit=pending_events,
    )
    await session.commit()
    mgr.publish_many(pending_events)

    return ApprovalResponse(
        id=row.id,
        workflow_id=row.workflow_id,
        task_id=row.task_id,
        reason=row.reason,
        status=row.status,
        requested_by=row.requested_by,
        decided_by=row.decided_by,
        decision_note=row.decision_note,
        requested_at=row.requested_at,
        decided_at=row.decided_at,
    )
