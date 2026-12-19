from __future__ import annotations

from typing import Any

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.base import new_id, utc_now
from app.db.models import ContextSnapshotModel, WorkflowModel
from app.sync.events import EventManager
from scuderia_contracts import EventSource, EventType


class ContextManager:
    def __init__(self, event_manager: EventManager | None = None) -> None:
        self._events = event_manager or EventManager()

    async def latest_data(self, session: AsyncSession, workflow_id: str) -> dict[str, Any]:
        stmt = (
            select(ContextSnapshotModel)
            .where(ContextSnapshotModel.workflow_id == workflow_id)
            .order_by(ContextSnapshotModel.version.desc())
            .limit(1)
        )
        snap = (await session.execute(stmt)).scalar_one_or_none()
        return dict(snap.data) if snap is not None else {}

    async def append_update(
        self,
        session: AsyncSession,
        *,
        workflow_id: str,
        patch: dict[str, Any],
        updated_by_task_id: str | None = None,
        broadcast_after_commit: list[Any] | None = None,
    ) -> ContextSnapshotModel:
        current = await self.latest_data(session, workflow_id)
        merged = {**current, **patch}

        res = await session.execute(
            select(func.coalesce(func.max(ContextSnapshotModel.version), 0)).where(
                ContextSnapshotModel.workflow_id == workflow_id
            )
        )
        next_version = int(res.scalar_one()) + 1

        snapshot = ContextSnapshotModel(
            id=new_id("ctx"),
            workflow_id=workflow_id,
            version=next_version,
            data=merged,
            updated_by_task_id=updated_by_task_id,
            created_at=utc_now(),
        )
        session.add(snapshot)
        wf = await session.get(WorkflowModel, workflow_id)
        if wf is not None:
            wf.context_snapshot_id = snapshot.id
        await session.flush()

        await self._events.record(
            session,
            workflow_id=workflow_id,
            task_id=updated_by_task_id,
            event_type=EventType.CONTEXT_UPDATED,
            source=EventSource.SYNC_ENGINE,
            payload={"context_snapshot_id": snapshot.id, "version": next_version},
            broadcast_after_commit=broadcast_after_commit,
        )
        return snapshot
