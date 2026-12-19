from __future__ import annotations

import httpx

from app.core.security import resolve_credential_ref
from app.db.base import utc_now
from scuderia_contracts import (
    CONTRACT_SCHEMA_VERSION,
    AgentExecutionInterface,
    AgentExecutionRequest,
    AgentExecutionResult,
    AgentExecutionStatus,
    AgentProfile,
    ContractError,
)


class A2AAgentAdapter(AgentExecutionInterface):
    """Interoperability adapter for Agent2Agent (A2A) JSON-RPC compatible endpoints."""

    async def execute(
        self,
        request: AgentExecutionRequest,
        *,
        agent: AgentProfile | None = None,
    ) -> AgentExecutionResult:
        if agent is None or not agent.endpoint:
            return AgentExecutionResult(
                schema_version=CONTRACT_SCHEMA_VERSION,
                execution_id=request.execution_id,
                workflow_id=request.workflow_id,
                task_id=request.task_id,
                attempt_number=request.attempt_number,
                agent_id=request.agent_id,
                status=AgentExecutionStatus.FAILED,
                summary="A2A agent endpoint missing.",
                output_payload={},
                produced_artifacts=[],
                emitted_messages=[],
                error=ContractError(
                    code="A2A_ENDPOINT_MISSING",
                    message="A2A agent must specify an endpoint URL.",
                    retryable=False,
                ),
                completed_at=utc_now(),
            )

        rpc_payload = {
            "jsonrpc": "2.0",
            "id": request.execution_id,
            "method": "tasks/send",
            "params": {
                "id": request.task_id,
                "metadata": {
                    "workflow_id": request.workflow_id,
                    "attempt_number": request.attempt_number,
                    "idempotency_key": request.idempotency_key,
                },
                "message": {
                    "role": "user",
                    "parts": [{"type": "text", "text": request.instructions}],
                },
            },
        }
        headers = {"Content-Type": "application/json"}
        token = resolve_credential_ref(agent.credential_ref)
        if token:
            headers["Authorization"] = f"Bearer {token}"

        try:
            async with httpx.AsyncClient(timeout=request.timeout_seconds) as client:
                res = await client.post(agent.endpoint, json=rpc_payload, headers=headers)
                res.raise_for_status()
                body = res.json()
        except httpx.TimeoutException:
            return AgentExecutionResult(
                schema_version=CONTRACT_SCHEMA_VERSION,
                execution_id=request.execution_id,
                workflow_id=request.workflow_id,
                task_id=request.task_id,
                attempt_number=request.attempt_number,
                agent_id=request.agent_id,
                status=AgentExecutionStatus.FAILED,
                summary="A2A request timed out.",
                output_payload={},
                produced_artifacts=[],
                emitted_messages=[],
                error=ContractError(
                    code="A2A_TIMEOUT",
                    message=f"A2A agent timed out after {request.timeout_seconds}s.",
                    retryable=True,
                ),
                completed_at=utc_now(),
            )
        except httpx.HTTPError as exc:
            return AgentExecutionResult(
                schema_version=CONTRACT_SCHEMA_VERSION,
                execution_id=request.execution_id,
                workflow_id=request.workflow_id,
                task_id=request.task_id,
                attempt_number=request.attempt_number,
                agent_id=request.agent_id,
                status=AgentExecutionStatus.FAILED,
                summary="A2A transport error.",
                output_payload={},
                produced_artifacts=[],
                emitted_messages=[],
                error=ContractError(
                    code="A2A_TRANSPORT_ERROR",
                    message=str(exc),
                    retryable=True,
                ),
                completed_at=utc_now(),
            )

        if "error" in body:
            return AgentExecutionResult(
                schema_version=CONTRACT_SCHEMA_VERSION,
                execution_id=request.execution_id,
                workflow_id=request.workflow_id,
                task_id=request.task_id,
                attempt_number=request.attempt_number,
                agent_id=request.agent_id,
                status=AgentExecutionStatus.FAILED,
                summary="A2A endpoint returned RPC error.",
                output_payload={},
                produced_artifacts=[],
                emitted_messages=[],
                error=ContractError(
                    code="A2A_RPC_ERROR",
                    message=str(body["error"]),
                    retryable=False,
                ),
                completed_at=utc_now(),
            )

        result_data = body.get("result") if isinstance(body.get("result"), dict) else {}
        return AgentExecutionResult(
            schema_version=CONTRACT_SCHEMA_VERSION,
            execution_id=request.execution_id,
            workflow_id=request.workflow_id,
            task_id=request.task_id,
            attempt_number=request.attempt_number,
            agent_id=request.agent_id,
            status=AgentExecutionStatus.COMPLETED,
            summary=str(result_data.get("summary", "A2A task completed.")),
            output_payload=result_data,
            produced_artifacts=[],
            emitted_messages=[],
            completed_at=utc_now(),
        )

    async def cancel(self, execution_id: str) -> bool:
        _ = execution_id
        return False

    async def health_check(self, agent: AgentProfile) -> bool:
        if not agent.endpoint:
            return False
        card_url = agent.endpoint.rstrip("/") + "/.well-known/agent.json"
        try:
            async with httpx.AsyncClient(timeout=4.0) as client:
                res = await client.get(card_url)
                return res.status_code < 500
        except httpx.HTTPError:
            return False
