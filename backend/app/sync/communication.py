from __future__ import annotations

from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import NotFoundError
from app.db.base import new_id, utc_now
from app.db.mappers import to_message
from app.db.models import AgentMessageModel, WorkflowModel
from app.sync.events import EventManager
from scuderia_contracts import AgentMessage, AgentMessageType, EventSource, EventType, ScuderiaEvent


class CommunicationManager:
    def __init__(self, event_manager: EventManager | None = None) -> None:
        self._events = event_manager or EventManager()

    async def send(
        self,
        session: AsyncSession,
        *,
        workflow_id: str,
        sender_agent_id: str,
        message_type: AgentMessageType,
        subject: str,
        content: str,
        task_id: str | None = None,
        recipient_agent_id: str | None = None,
        payload: dict[str, Any] | None = None,
        artifact_refs: list[str] | None = None,
        correlation_id: str | None = None,
        reply_to_message_id: str | None = None,
    ) -> AgentMessage:
        wf = await session.get(WorkflowModel, workflow_id)
        if wf is None:
            raise NotFoundError("Workflow", workflow_id)

        model = AgentMessageModel(
            id=new_id("msg"),
            workflow_id=workflow_id,
            task_id=task_id,
            sender_agent_id=sender_agent_id,
            recipient_agent_id=recipient_agent_id,
            message_type=message_type.value,
            subject=subject,
            content=content,
            payload=payload or {},
            artifact_refs=artifact_refs or [],
            correlation_id=correlation_id,
            reply_to_message_id=reply_to_message_id,
            timestamp=utc_now(),
        )
        session.add(model)
        await session.flush()

        pending_events: list[ScuderiaEvent] = []
        await self._events.record(
            session,
            workflow_id=workflow_id,
            task_id=task_id,
            agent_id=sender_agent_id,
            event_type=EventType.MESSAGE_SENT,
            source=EventSource.SYNC_ENGINE,
            payload={
                "message_id": model.id,
                "message_type": message_type.value,
                "recipient_agent_id": recipient_agent_id,
                "subject": subject,
            },
            broadcast_after_commit=pending_events,
        )
        await session.commit()
        self._events.publish_many(pending_events)
        return to_message(model)

    async def list_for_workflow(
        self, session: AsyncSession, workflow_id: str
    ) -> list[AgentMessage]:
        stmt = (
            select(AgentMessageModel)
            .where(AgentMessageModel.workflow_id == workflow_id)
            .order_by(AgentMessageModel.timestamp.asc())
        )
        rows = (await session.execute(stmt)).scalars().all()
        return [to_message(row) for row in rows]
