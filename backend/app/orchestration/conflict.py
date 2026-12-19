from __future__ import annotations

from dataclasses import dataclass

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import ArtifactModel
from app.sync.events import EventManager
from scuderia_contracts import EventSeverity, EventSource, EventType


@dataclass(frozen=True)
class ArtifactConflict:
    artifact_key: str
    artifact_ids: list[str]
    checksums: list[str]


class ConflictResolver:
    """Detects incompatible artifact outputs sharing the same key across tasks."""

    def __init__(self, event_manager: EventManager | None = None) -> None:
        self._events = event_manager or EventManager()

    async def detect_artifact_conflicts(
        self,
        session: AsyncSession,
        workflow_id: str,
        *,
        broadcast_after_commit: list[object] | None = None,
    ) -> list[ArtifactConflict]:
        stmt = select(ArtifactModel).where(ArtifactModel.workflow_id == workflow_id)
        rows = (await session.execute(stmt)).scalars().all()

        by_key: dict[str, list[ArtifactModel]] = {}
        for row in rows:
            by_key.setdefault(row.key, []).append(row)

        conflicts: list[ArtifactConflict] = []
        for key, group in by_key.items():
            # Distinct tasks producing different checksums for the same key indicate a conflict.
            producers = {row.task_id for row in group}
            checksums = sorted({row.checksum_sha256 for row in group})
            if len(producers) > 1 and len(checksums) > 1:
                conflict = ArtifactConflict(
                    artifact_key=key,
                    artifact_ids=[row.id for row in group],
                    checksums=checksums,
                )
                conflicts.append(conflict)
                await self._events.record(
                    session,
                    workflow_id=workflow_id,
                    event_type=EventType.CONFLICT_DETECTED,
                    severity=EventSeverity.WARNING,
                    source=EventSource.ORCHESTRATOR,
                    payload={
                        "artifact_key": key,
                        "artifact_ids": conflict.artifact_ids,
                        "checksums": conflict.checksums,
                    },
                    broadcast_after_commit=broadcast_after_commit,  # type: ignore[arg-type]
                )
        return conflicts
