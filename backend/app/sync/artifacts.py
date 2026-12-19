from __future__ import annotations

import hashlib
from pathlib import Path
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.core.exceptions import ValidationDomainError
from app.db.base import new_id, utc_now
from app.db.mappers import to_artifact
from app.db.models import ArtifactModel
from app.sync.events import EventManager
from scuderia_contracts import Artifact, ArtifactType, EventSource, EventType


class ArtifactManager:
    def __init__(
        self,
        *,
        settings: Settings | None = None,
        event_manager: EventManager | None = None,
    ) -> None:
        self._settings = settings or get_settings()
        self._events = event_manager or EventManager()

    def _safe_artifact_path(self, workflow_id: str, key: str, version: int) -> tuple[Path, str]:
        base = self._settings.artifacts_dir.resolve()
        safe_wf = "".join(ch for ch in workflow_id if ch.isalnum() or ch in ("-", "_"))
        safe_key = "".join(ch for ch in key if ch.isalnum() or ch in ("-", "_", "."))
        rel = Path(safe_wf) / f"{safe_key}.v{version}.blob"
        target = (base / rel).resolve()
        if base not in target.parents:
            raise ValidationDomainError("Unsafe artifact storage path rejected.")
        target.parent.mkdir(parents=True, exist_ok=True)
        return target, f"artifact://{rel.as_posix()}"

    async def store(
        self,
        session: AsyncSession,
        *,
        workflow_id: str,
        task_id: str,
        produced_by_agent_id: str,
        key: str,
        name: str,
        artifact_type: ArtifactType,
        mime_type: str,
        content: str,
        metadata: dict[str, Any] | None = None,
        broadcast_after_commit: list[Any] | None = None,
    ) -> Artifact:
        raw = content.encode("utf-8")
        max_bytes = self._settings.max_artifact_size_mb * 1024 * 1024
        if len(raw) > max_bytes:
            max_mb = self._settings.max_artifact_size_mb
            raise ValidationDomainError(
                f"Artifact '{key}' exceeds max allowed size ({max_mb} MB)."
            )

        checksum = hashlib.sha256(raw).hexdigest()
        res = await session.execute(
            select(func.coalesce(func.max(ArtifactModel.version), 0)).where(
                ArtifactModel.workflow_id == workflow_id,
                ArtifactModel.key == key,
            )
        )
        next_version = int(res.scalar_one()) + 1

        target_path, storage_uri = self._safe_artifact_path(workflow_id, key, next_version)
        target_path.write_bytes(raw)

        preview = content[:4000] if mime_type.startswith("text/") or "json" in mime_type else None
        model = ArtifactModel(
            id=new_id("art"),
            workflow_id=workflow_id,
            task_id=task_id,
            produced_by_agent_id=produced_by_agent_id,
            key=key,
            name=name,
            artifact_type=artifact_type.value,
            mime_type=mime_type,
            version=next_version,
            checksum_sha256=checksum,
            size_bytes=len(raw),
            storage_uri=storage_uri,
            inline_preview=preview,
            metadata_json=metadata or {},
            created_at=utc_now(),
        )
        session.add(model)
        await session.flush()

        await self._events.record(
            session,
            workflow_id=workflow_id,
            task_id=task_id,
            agent_id=produced_by_agent_id,
            event_type=EventType.ARTIFACT_CREATED,
            source=EventSource.SYNC_ENGINE,
            payload={
                "artifact_id": model.id,
                "key": key,
                "version": next_version,
                "checksum_sha256": checksum,
            },
            broadcast_after_commit=broadcast_after_commit,
        )
        return to_artifact(model)

    async def list_for_workflow(self, session: AsyncSession, workflow_id: str) -> list[Artifact]:
        stmt = (
            select(ArtifactModel)
            .where(ArtifactModel.workflow_id == workflow_id)
            .order_by(ArtifactModel.created_at.asc())
        )
        rows = (await session.execute(stmt)).scalars().all()
        return [to_artifact(row) for row in rows]

    async def available_keys(self, session: AsyncSession, workflow_id: str) -> set[str]:
        stmt = select(ArtifactModel.key).where(ArtifactModel.workflow_id == workflow_id).distinct()
        return set((await session.execute(stmt)).scalars().all())
