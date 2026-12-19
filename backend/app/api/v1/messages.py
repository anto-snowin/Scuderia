from __future__ import annotations

from fastapi import APIRouter, Depends, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import Principal, get_current_principal
from app.db.session import get_db_session
from app.schemas.api import MessageCreateRequest
from app.sync.communication import CommunicationManager
from scuderia_contracts import AgentMessage

router = APIRouter(tags=["messages"])
comm_manager = CommunicationManager()


@router.post("/messages", response_model=AgentMessage, status_code=status.HTTP_201_CREATED)
async def send_message(
    payload: MessageCreateRequest,
    session: AsyncSession = Depends(get_db_session),
    _principal: Principal = Depends(get_current_principal),
) -> AgentMessage:
    return await comm_manager.send(
        session,
        workflow_id=payload.workflow_id,
        task_id=payload.task_id,
        sender_agent_id=payload.sender_agent_id,
        recipient_agent_id=payload.recipient_agent_id,
        message_type=payload.message_type,
        subject=payload.subject,
        content=payload.content,
        payload=payload.payload,
        artifact_refs=payload.artifact_refs,
        correlation_id=payload.correlation_id,
        reply_to_message_id=payload.reply_to_message_id,
    )


@router.get("/workflows/{workflow_id}/messages", response_model=list[AgentMessage])
async def list_workflow_messages(
    workflow_id: str,
    session: AsyncSession = Depends(get_db_session),
    _principal: Principal = Depends(get_current_principal),
) -> list[AgentMessage]:
    return await comm_manager.list_for_workflow(session, workflow_id)
