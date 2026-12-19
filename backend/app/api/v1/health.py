from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy import func, select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app import __version__
from app.db.base import utc_now
from app.db.models import AgentModel, WorkflowModel
from app.db.session import get_db_session
from scuderia_contracts import (
    CONTRACT_SCHEMA_VERSION,
    RuntimeHealthState,
    RuntimeHealthStatus,
    WorkflowStatus,
)

router = APIRouter(tags=["health"])


@router.get("/health", response_model=RuntimeHealthStatus)
async def health_check(session: AsyncSession = Depends(get_db_session)) -> RuntimeHealthStatus:
    status = RuntimeHealthState.HEALTHY
    active_workflows = 0
    registered_agents = 0
    try:
        await session.execute(text("SELECT 1"))
        wf_res = await session.execute(
            select(func.count(WorkflowModel.id)).where(
                WorkflowModel.status == WorkflowStatus.RUNNING.value
            )
        )
        ag_res = await session.execute(select(func.count(AgentModel.id)))
        active_workflows = int(wf_res.scalar_one())
        registered_agents = int(ag_res.scalar_one())
    except Exception:
        status = RuntimeHealthState.DEGRADED

    return RuntimeHealthStatus(
        schema_version=CONTRACT_SCHEMA_VERSION,
        reachable=True,
        status=status,
        version=__version__,
        active_workflows=active_workflows,
        registered_agents=registered_agents,
        checked_at=utc_now(),
    )
