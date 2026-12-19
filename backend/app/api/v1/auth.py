from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.core.exceptions import ConflictError, UnauthorizedError
from app.core.security import (
    Principal,
    create_access_token,
    get_current_principal,
    hash_password,
    verify_password,
)
from app.db.base import new_id
from app.db.models import UserModel
from app.db.session import get_db_session
from app.schemas.api import AuthRegisterRequest, AuthTokenRequest, AuthTokenResponse

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/register", response_model=AuthTokenResponse, status_code=201)
async def register_user(
    payload: AuthRegisterRequest,
    session: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
) -> AuthTokenResponse:
    existing = (
        await session.execute(select(UserModel).where(UserModel.email == payload.email.lower()))
    ).scalar_one_or_none()
    if existing is not None:
        raise ConflictError("A user with this email already exists.", code="EMAIL_EXISTS")

    user = UserModel(
        id=new_id("usr"),
        email=payload.email.lower(),
        display_name=payload.display_name,
        password_hash=hash_password(payload.password),
        role="operator",
        is_active=True,
    )
    session.add(user)
    await session.commit()

    token = create_access_token(user.id, role=user.role, settings=settings)
    return AuthTokenResponse(
        access_token=token,
        user_id=user.id,
        email=user.email,
        role=user.role,
    )


@router.post("/token", response_model=AuthTokenResponse)
async def issue_token(
    payload: AuthTokenRequest,
    session: AsyncSession = Depends(get_db_session),
    settings: Settings = Depends(get_settings),
) -> AuthTokenResponse:
    user = (
        await session.execute(select(UserModel).where(UserModel.email == payload.email.lower()))
    ).scalar_one_or_none()
    if (
        user is None
        or not user.is_active
        or not verify_password(payload.password, user.password_hash)
    ):
        raise UnauthorizedError("Invalid email or password.")

    token = create_access_token(user.id, role=user.role, settings=settings)
    return AuthTokenResponse(
        access_token=token,
        user_id=user.id,
        email=user.email,
        role=user.role,
    )


@router.get("/me")
async def get_me(principal: Principal = Depends(get_current_principal)) -> dict[str, object]:
    return {
        "user_id": principal.user_id,
        "role": principal.role,
        "authenticated": principal.authenticated,
    }
