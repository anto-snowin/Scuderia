from __future__ import annotations

import hashlib
import hmac
import json

import httpx
from pydantic import ValidationError

from app.core.security import resolve_credential_ref
from app.db.base import utc_now
from scuderia_contracts import (
    CONTRACT_SCHEMA_VERSION,
    AgentExecutionInterface,
    AgentExecutionRequest,
    AgentExecutionResult,
    AgentExecutionStatus,
    AgentProfile,
    AuthScheme,
    ContractError,
)


class ExternalHttpAgentAdapter(AgentExecutionInterface):
    """Dispatches tasks to external HTTP agents and strictly validates untrusted responses."""

    def __init__(self, endpoint_lookup: dict[str, AgentProfile] | None = None) -> None:
        self._endpoints = endpoint_lookup or {}

    def _headers_for(self, agent: AgentProfile, body_bytes: bytes) -> dict[str, str]:
        headers = {"Content-Type": "application/json", "Accept": "application/json"}
        secret = resolve_credential_ref(agent.credential_ref)
        if not secret:
            return headers
        if agent.auth_scheme == AuthScheme.BEARER_SECRET_REF:
            headers["Authorization"] = f"Bearer {secret}"
        elif agent.auth_scheme == AuthScheme.HMAC_SECRET_REF:
            sig = hmac.new(secret.encode("utf-8"), body_bytes, hashlib.sha256).hexdigest()
            headers["X-Scuderia-Signature"] = f"sha256={sig}"
        return headers

    def _failed(
        self, request: AgentExecutionRequest, code: str, message: str, *, retryable: bool
    ) -> AgentExecutionResult:
        return AgentExecutionResult(
            schema_version=CONTRACT_SCHEMA_VERSION,
            execution_id=request.execution_id,
            workflow_id=request.workflow_id,
            task_id=request.task_id,
            attempt_number=request.attempt_number,
            agent_id=request.agent_id,
            status=AgentExecutionStatus.FAILED,
            summary=message,
            output_payload={},
            produced_artifacts=[],
            emitted_messages=[],
            error=ContractError(code=code, message=message, retryable=retryable),
            completed_at=utc_now(),
        )

    async def execute(
        self,
        request: AgentExecutionRequest,
        *,
        agent: AgentProfile | None = None,
    ) -> AgentExecutionResult:
        target = agent or self._endpoints.get(request.agent_id)
        if target is None or not target.endpoint:
            return self._failed(
                request,
                "EXTERNAL_ENDPOINT_MISSING",
                f"External agent '{request.agent_id}' does not declare a reachable endpoint.",
                retryable=False,
            )

        body = json.dumps(request.model_dump(mode="json")).encode("utf-8")
        headers = self._headers_for(target, body)
        headers["Idempotency-Key"] = request.idempotency_key

        try:
            async with httpx.AsyncClient(timeout=request.timeout_seconds) as client:
                response = await client.post(target.endpoint, content=body, headers=headers)
        except httpx.TimeoutException:
            return self._failed(
                request,
                "AGENT_TIMEOUT",
                f"External agent '{target.id}' timed out after {request.timeout_seconds}s.",
                retryable=True,
            )
        except httpx.HTTPError as exc:
            return self._failed(
                request,
                "AGENT_CONNECTION_ERROR",
                f"Connection to external agent failed: {exc}",
                retryable=True,
            )

        if response.status_code >= 500:
            return self._failed(
                request,
                f"AGENT_HTTP_{response.status_code}",
                f"External agent returned HTTP {response.status_code}.",
                retryable=True,
            )
        if response.status_code >= 400:
            return self._failed(
                request,
                f"AGENT_HTTP_{response.status_code}",
                f"External agent rejected task with HTTP {response.status_code}.",
                retryable=False,
            )

        try:
            return AgentExecutionResult.model_validate(response.json())
        except (ValueError, ValidationError) as exc:
            return self._failed(
                request,
                "UNTRUSTED_OUTPUT_INVALID",
                f"External agent output failed strict contract validation: {exc}",
                retryable=False,
            )

    async def cancel(self, execution_id: str) -> bool:
        _ = execution_id
        return False

    async def health_check(self, agent: AgentProfile) -> bool:
        if not agent.endpoint:
            return False
        health_url = agent.endpoint.rstrip("/") + "/health"
        try:
            async with httpx.AsyncClient(timeout=4.0) as client:
                res = await client.get(health_url)
                return res.status_code < 500
        except httpx.HTTPError:
            return False
