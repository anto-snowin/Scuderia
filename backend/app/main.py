from __future__ import annotations

import uuid
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Any

from fastapi import APIRouter, FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app import __version__
from app.api.v1 import agents, auth, events, health, messages, tasks, workflows
from app.core.config import get_settings
from app.core.exceptions import ScuderiaError
from app.core.logging import configure_logging
from app.core.security import SlidingWindowRateLimiter
from app.db.session import create_all_tables, dispose_engine, init_db_engine


def _error_payload(
    *,
    code: str,
    message: str,
    retryable: bool = False,
    trace_id: str | None = None,
    details: dict[str, Any] | None = None,
) -> dict[str, Any]:
    return {
        "error": {
            "code": code,
            "message": message,
            "retryable": retryable,
            "trace_id": trace_id,
            "details": details or {},
        }
    }


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    settings = get_settings()
    configure_logging(level=settings.log_level, log_format=settings.log_format)
    init_db_engine(settings.database_url, echo=settings.db_echo)
    await create_all_tables()
    yield
    await dispose_engine()


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title="Scuderia Runtime API",
        version=__version__,
        description="Universal AI Agent Coordination & Synchronization Platform",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    limiter = SlidingWindowRateLimiter(settings.rate_limit_rpm)

    @app.middleware("http")
    async def request_context_and_rate_limit(request: Request, call_next: Any) -> Any:
        trace_id = request.headers.get("X-Trace-ID") or f"req_{uuid.uuid4().hex[:12]}"
        request.state.trace_id = trace_id
        client_ip = request.client.host if request.client else "unknown"
        if not request.url.path.endswith("/health") and not limiter.allow(client_ip):
            return JSONResponse(
                status_code=429,
                content=_error_payload(
                    code="RATE_LIMIT_EXCEEDED",
                    message="Rate limit exceeded. Retry shortly.",
                    retryable=True,
                    trace_id=trace_id,
                ),
                headers={"X-Trace-ID": trace_id},
            )
        response = await call_next(request)
        response.headers["X-Trace-ID"] = trace_id
        return response

    @app.exception_handler(ScuderiaError)
    async def scuderia_error_handler(request: Request, exc: ScuderiaError) -> JSONResponse:
        trace_id = getattr(request.state, "trace_id", None)
        return JSONResponse(
            status_code=exc.status_code,
            content=_error_payload(
                code=exc.code,
                message=exc.message,
                retryable=exc.retryable,
                trace_id=trace_id,
                details=exc.details,
            ),
        )

    @app.exception_handler(RequestValidationError)
    async def validation_error_handler(
        request: Request, exc: RequestValidationError
    ) -> JSONResponse:
        trace_id = getattr(request.state, "trace_id", None)
        return JSONResponse(
            status_code=422,
            content=_error_payload(
                code="REQUEST_VALIDATION_ERROR",
                message="Request payload failed schema validation.",
                retryable=False,
                trace_id=trace_id,
                details={"errors": exc.errors()},
            ),
        )

    v1 = APIRouter(prefix=settings.api_prefix)
    v1.include_router(health.router)
    v1.include_router(auth.router)
    v1.include_router(agents.router)
    v1.include_router(workflows.router)
    v1.include_router(tasks.router)
    v1.include_router(messages.router)
    v1.include_router(events.router)
    app.include_router(v1)
    return app


app = create_app()
