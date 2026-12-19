from __future__ import annotations

from collections.abc import Awaitable, Callable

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

NativeHandler = Callable[[AgentExecutionRequest], Awaitable[AgentExecutionResult]]


class NativeAgentAdapter(AgentExecutionInterface):
    """Executes Scuderia-managed native Python agent handlers via the standard contract."""

    def __init__(self) -> None:
        self._handlers: dict[str, NativeHandler] = {}

    def register_handler(self, agent_id_or_capability: str, handler: NativeHandler) -> None:
        self._handlers[agent_id_or_capability] = handler

    def has_handler(self, request: AgentExecutionRequest) -> bool:
        if request.agent_id in self._handlers:
            return True
        return any(cap in self._handlers for cap in request.required_capabilities)

    async def execute(self, request: AgentExecutionRequest) -> AgentExecutionResult:
        handler = self._handlers.get(request.agent_id)
        if handler is None:
            for cap in request.required_capabilities:
                if cap in self._handlers:
                    handler = self._handlers[cap]
                    break

        if handler is None:
            return AgentExecutionResult(
                schema_version=CONTRACT_SCHEMA_VERSION,
                execution_id=request.execution_id,
                workflow_id=request.workflow_id,
                task_id=request.task_id,
                attempt_number=request.attempt_number,
                agent_id=request.agent_id,
                status=AgentExecutionStatus.FAILED,
                summary="No native handler registered for this agent or capability.",
                output_payload={},
                produced_artifacts=[],
                emitted_messages=[],
                error=ContractError(
                    code="NATIVE_HANDLER_MISSING",
                    message=(
                        f"Native agent '{request.agent_id}' has no registered handler for "
                        f"{request.required_capabilities}."
                    ),
                    retryable=False,
                ),
                completed_at=utc_now(),
            )

        return await handler(request)

    async def cancel(self, execution_id: str) -> bool:
        _ = execution_id
        return False

    async def health_check(self, agent: AgentProfile) -> bool:
        if agent.id in self._handlers:
            return True
        return any(cap.name in self._handlers for cap in agent.capabilities)


native_adapter = NativeAgentAdapter()
