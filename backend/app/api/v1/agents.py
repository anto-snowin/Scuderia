from __future__ import annotations

from fastapi import APIRouter, Depends, Response, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.adapters.mcp import McpToolAdapter
from app.adapters.registry import AdapterDispatcher
from app.core.config import Settings, get_settings
from app.core.exceptions import NotFoundError
from app.core.security import Principal, encrypt_secret, get_current_principal
from app.db.base import new_id, utc_now
from app.db.mappers import to_agent_profile
from app.db.models import AgentCapabilityModel, AgentModel, AuditLogModel
from app.db.session import get_db_session
from app.schemas.api import AgentHealthResponse, AgentRegisterRequest, AgentUpdateRequest
from scuderia_contracts import AgentProfile, AgentStatus, AgentType

router = APIRouter(prefix="/agents", tags=["agents"])


@router.post("/register", response_model=AgentProfile, status_code=status.HTTP_201_CREATED)
async def register_agent(
    payload: AgentRegisterRequest,
    session: AsyncSession = Depends(get_db_session),
    principal: Principal = Depends(get_current_principal),
    settings: Settings = Depends(get_settings),
) -> AgentProfile:
    agent_id = new_id("agt")
    encrypted = (
        encrypt_secret(payload.secret_value, settings=settings) if payload.secret_value else None
    )

    model = AgentModel(
        id=agent_id,
        name=payload.name,
        description=payload.description,
        agent_type=payload.agent_type.value,
        protocol=payload.protocol.value,
        endpoint=payload.endpoint,
        auth_scheme=payload.auth_scheme.value,
        credential_ref=payload.credential_ref,
        encrypted_secret=encrypted,
        status=AgentStatus.AVAILABLE.value,
        enabled=payload.enabled,
        max_concurrency=payload.max_concurrency,
        timeout_seconds=payload.timeout_seconds,
        metadata_json=payload.metadata,
        last_active_at=utc_now(),
        created_at=utc_now(),
        updated_at=utc_now(),
    )
    for cap in payload.capabilities:
        model.capabilities.append(
            AgentCapabilityModel(
                id=new_id("cap"),
                agent_id=agent_id,
                name=cap.name,
                category=cap.category.value,
                description=cap.description,
                input_modalities=[m.value for m in cap.input_modalities],
                output_modalities=[m.value for m in cap.output_modalities],
                tools_supported=cap.tools_supported,
                supports_parallel=cap.supports_parallel,
                supports_streaming=cap.supports_streaming,
                requires_human_approval=cap.requires_human_approval,
                confidence_score=cap.confidence_score,
            )
        )

    session.add(model)
    session.add(
        AuditLogModel(
            id=new_id("aud"),
            actor_id=principal.user_id,
            action="agent.registered",
            resource_type="agent",
            resource_id=agent_id,
            details={"name": payload.name, "protocol": payload.protocol.value},
        )
    )
    await session.commit()
    loaded = (
        await session.execute(
            select(AgentModel)
            .options(selectinload(AgentModel.capabilities))
            .where(AgentModel.id == agent_id)
        )
    ).scalar_one()
    return to_agent_profile(loaded)


@router.get("", response_model=list[AgentProfile])
async def list_agents(
    session: AsyncSession = Depends(get_db_session),
    _principal: Principal = Depends(get_current_principal),
) -> list[AgentProfile]:
    rows = (
        (
            await session.execute(
                select(AgentModel)
                .options(selectinload(AgentModel.capabilities))
                .order_by(AgentModel.created_at.desc())
            )
        )
        .scalars()
        .all()
    )
    return [to_agent_profile(row) for row in rows]


@router.get("/{agent_id}", response_model=AgentProfile)
async def get_agent(
    agent_id: str,
    session: AsyncSession = Depends(get_db_session),
    _principal: Principal = Depends(get_current_principal),
) -> AgentProfile:
    row = (
        await session.execute(
            select(AgentModel)
            .options(selectinload(AgentModel.capabilities))
            .where(AgentModel.id == agent_id)
        )
    ).scalar_one_or_none()
    if row is None:
        raise NotFoundError("Agent", agent_id)
    return to_agent_profile(row)


@router.patch("/{agent_id}", response_model=AgentProfile)
async def update_agent(
    agent_id: str,
    payload: AgentUpdateRequest,
    session: AsyncSession = Depends(get_db_session),
    principal: Principal = Depends(get_current_principal),
) -> AgentProfile:
    row = (
        await session.execute(
            select(AgentModel)
            .options(selectinload(AgentModel.capabilities))
            .where(AgentModel.id == agent_id)
        )
    ).scalar_one_or_none()
    if row is None:
        raise NotFoundError("Agent", agent_id)

    if payload.name is not None:
        row.name = payload.name
    if payload.description is not None:
        row.description = payload.description
    if payload.endpoint is not None:
        row.endpoint = payload.endpoint
    if payload.status is not None:
        row.status = payload.status.value
    if payload.enabled is not None:
        row.enabled = payload.enabled
    if payload.max_concurrency is not None:
        row.max_concurrency = payload.max_concurrency
    if payload.timeout_seconds is not None:
        row.timeout_seconds = payload.timeout_seconds
    if payload.metadata is not None:
        row.metadata_json = payload.metadata
    row.updated_at = utc_now()

    session.add(
        AuditLogModel(
            id=new_id("aud"),
            actor_id=principal.user_id,
            action="agent.updated",
            resource_type="agent",
            resource_id=agent_id,
            details=payload.model_dump(exclude_none=True),
        )
    )
    await session.commit()
    return to_agent_profile(row)


@router.delete("/{agent_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_agent(
    agent_id: str,
    session: AsyncSession = Depends(get_db_session),
    principal: Principal = Depends(get_current_principal),
) -> Response:
    row = await session.get(AgentModel, agent_id)
    if row is None:
        raise NotFoundError("Agent", agent_id)
    await session.delete(row)
    session.add(
        AuditLogModel(
            id=new_id("aud"),
            actor_id=principal.user_id,
            action="agent.deleted",
            resource_type="agent",
            resource_id=agent_id,
            details={},
        )
    )
    await session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/{agent_id}/check", response_model=AgentHealthResponse)
async def check_agent_connectivity(
    agent_id: str,
    session: AsyncSession = Depends(get_db_session),
    _principal: Principal = Depends(get_current_principal),
) -> AgentHealthResponse:
    row = (
        await session.execute(
            select(AgentModel)
            .options(selectinload(AgentModel.capabilities))
            .where(AgentModel.id == agent_id)
        )
    ).scalar_one_or_none()
    if row is None:
        raise NotFoundError("Agent", agent_id)

    profile = to_agent_profile(row)
    if profile.agent_type == AgentType.MCP:
        ok, detail = await McpToolAdapter().health_check(profile)
    else:
        ok, detail = await AdapterDispatcher().health_check(profile)

    row.status = AgentStatus.AVAILABLE.value if ok else AgentStatus.OFFLINE.value
    row.last_active_at = utc_now() if ok else row.last_active_at
    await session.commit()
    return AgentHealthResponse(
        agent_id=agent_id,
        reachable=ok,
        status=AgentStatus(row.status),
        detail=detail,
    )
