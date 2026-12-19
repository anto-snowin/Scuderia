from __future__ import annotations

from scuderia_contracts import (
    CONTRACT_SCHEMA_VERSION,
    AgentExecutionStatus,
    HostCapabilities,
    HostDelegationRequest,
    HostDelegationResult,
    HostExecutionAdapterContract,
    HostPlatformKind,
    ScuderiaEvent,
    TaskError,
)


class HostBridgeAdapter(HostExecutionAdapterContract):
    """Represents host-delegated execution pending completion by the active AI host."""

    def __init__(self, platform: HostPlatformKind = HostPlatformKind.GENERIC_HOST) -> None:
        self._platform = platform
        self._pending: dict[str, HostDelegationRequest] = {}

    async def probe_capabilities(self) -> HostCapabilities:
        return HostCapabilities(
            schema_version=CONTRACT_SCHEMA_VERSION,
            platform=self._platform,
            supports_subagents=True,
            supports_parallel_delegation=True,
            supports_background_tasks=True,
            supports_mcp_tools=True,
            supports_workspace_isolation=True,
            max_concurrent_subagents=4,
        )

    async def delegate_task(self, request: HostDelegationRequest) -> HostDelegationResult:
        delegation_id = f"host_{request.workflow_id}_{request.task_id}"
        self._pending[delegation_id] = request
        return HostDelegationResult(
            schema_version=CONTRACT_SCHEMA_VERSION,
            workflow_id=request.workflow_id,
            task_id=request.task_id,
            host_delegation_id=delegation_id,
            status=AgentExecutionStatus.WAITING_FOR_APPROVAL
            if request.requires_approval
            else AgentExecutionStatus.COMPLETED,
            output_summary="Delegation envelope queued for active AI host execution.",
            output_payload={"delegation_id": delegation_id, "queued_for_host": True},
            produced_artifacts=[],
            error=None
            if not request.requires_approval
            else TaskError(
                code="APPROVAL_REQUIRED",
                message="Host delegation requires human approval before execution.",
                retryable=False,
            ),
        )

    async def cancel_delegation(self, host_delegation_id: str) -> bool:
        return self._pending.pop(host_delegation_id, None) is not None

    async def sync_to_runtime(self, workflow_id: str, event: ScuderiaEvent) -> None:
        _ = (workflow_id, event)
