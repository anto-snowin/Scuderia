from __future__ import annotations

import asyncio
from collections.abc import AsyncIterator

from fastapi import APIRouter, Depends, Header, Query, Request
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import Principal, get_current_principal
from app.db.session import get_db_session
from app.sync.events import EventManager, event_broker
from scuderia_contracts import ScuderiaEvent

router = APIRouter(tags=["events"])
event_manager = EventManager()


def _format_sse(event: ScuderiaEvent) -> str:
    data = event.model_dump_json()
    return f"id: {event.sequence_number}\nevent: scuderia\ndata: {data}\n\n"


@router.get("/workflows/{workflow_id}/events", response_model=None)
async def get_workflow_events(
    workflow_id: str,
    request: Request,
    after_sequence: int = Query(default=0, ge=0),
    stream: bool | None = Query(default=None),
    last_event_id: str | None = Header(default=None, alias="Last-Event-ID"),
    session: AsyncSession = Depends(get_db_session),
    _principal: Principal = Depends(get_current_principal),
) -> list[ScuderiaEvent] | StreamingResponse:
    cursor = after_sequence
    if last_event_id and last_event_id.isdigit():
        cursor = max(cursor, int(last_event_id))

    wants_sse = stream is True or (
        stream is None and "text/event-stream" in request.headers.get("accept", "")
    )

    history = await event_manager.list_events(session, workflow_id, after_sequence=cursor)
    if not wants_sse:
        return history

    async def _event_stream() -> AsyncIterator[str]:
        last_seq = cursor
        for ev in history:
            last_seq = max(last_seq, ev.sequence_number)
            yield _format_sse(ev)

        sub = event_broker.subscribe(workflow_id).__aiter__()
        while True:
            if await request.is_disconnected():
                break
            try:
                next_ev = await asyncio.wait_for(sub.__anext__(), timeout=15.0)
                if next_ev.sequence_number > last_seq:
                    last_seq = next_ev.sequence_number
                    yield _format_sse(next_ev)
            except TimeoutError:
                yield ": keep-alive\n\n"

    return StreamingResponse(
        _event_stream(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )
