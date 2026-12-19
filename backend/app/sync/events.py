from __future__ import annotations

import asyncio
from collections import defaultdict
from collections.abc import AsyncIterator
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.base import new_id, utc_now
from app.db.mappers import to_event
from app.db.models import EventModel
from scuderia_contracts import EventSeverity, EventSource, EventType, ScuderiaEvent


class EventBroker:
    """In-process pub/sub fan-out backing Server-Sent Events without a message broker."""

    def __init__(self) -> None:
        self._subscribers: dict[str, set[asyncio.Queue[ScuderiaEvent]]] = defaultdict(set)

    def publish(self, event: ScuderiaEvent) -> None:
        queues = list(self._subscribers.get(event.workflow_id, ()))
        for queue in queues:
            try:
                queue.put_nowait(event)
            except asyncio.QueueFull:
                # Drop oldest-not-applicable; SSE client can replay via sequence_number.
                continue

    async def subscribe(self, workflow_id: str) -> AsyncIterator[ScuderiaEvent]:
        queue: asyncio.Queue[ScuderiaEvent] = asyncio.Queue(maxsize=256)
        self._subscribers[workflow_id].add(queue)
        try:
            while True:
                item = await queue.get()
                yield item
        finally:
            self._subscribers[workflow_id].discard(queue)
            if not self._subscribers[workflow_id]:
                self._subscribers.pop(workflow_id, None)


event_broker = EventBroker()


class EventManager:
    def __init__(self, broker: EventBroker | None = None) -> None:
        self._broker = broker or event_broker

    async def record(
        self,
        session: AsyncSession,
        *,
        workflow_id: str,
        event_type: EventType,
        source: EventSource,
        payload: dict[str, Any] | None = None,
        severity: EventSeverity = EventSeverity.INFO,
        task_id: str | None = None,
        agent_id: str | None = None,
        trace_id: str | None = None,
        broadcast_after_commit: list[ScuderiaEvent] | None = None,
    ) -> ScuderiaEvent:
        result = await session.execute(
            select(func.coalesce(func.max(EventModel.sequence_number), 0)).where(
                EventModel.workflow_id == workflow_id
            )
        )
        next_seq = int(result.scalar_one()) + 1

        model = EventModel(
            id=new_id("evt"),
            sequence_number=next_seq,
            workflow_id=workflow_id,
            task_id=task_id,
            agent_id=agent_id,
            event_type=event_type.value,
            severity=severity.value,
            source=source.value,
            payload=payload or {},
            trace_id=trace_id,
            timestamp=utc_now(),
        )
        session.add(model)
        await session.flush()
        event = to_event(model)
        if broadcast_after_commit is not None:
            broadcast_after_commit.append(event)
        else:
            self._broker.publish(event)
        return event

    async def list_events(
        self,
        session: AsyncSession,
        workflow_id: str,
        *,
        after_sequence: int = 0,
        limit: int = 500,
    ) -> list[ScuderiaEvent]:
        stmt = (
            select(EventModel)
            .where(
                EventModel.workflow_id == workflow_id,
                EventModel.sequence_number > after_sequence,
            )
            .order_by(EventModel.sequence_number.asc())
            .limit(limit)
        )
        rows = (await session.execute(stmt)).scalars().all()
        return [to_event(row) for row in rows]

    def publish_many(self, events: list[ScuderiaEvent]) -> None:
        for ev in events:
            self._broker.publish(ev)
