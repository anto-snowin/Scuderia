from __future__ import annotations

from app.adapters.a2a import A2AAgentAdapter
from app.adapters.external_http import ExternalHttpAgentAdapter
from app.adapters.native import NativeAgentAdapter, native_adapter
from scuderia_contracts import (
    AgentExecutionRequest,
    AgentExecutionResult,
    AgentProfile,
    AgentProtocol,
)


class AdapterDispatcher:
    def __init__(
        self,
        *,
        native: NativeAgentAdapter | None = None,
        external: ExternalHttpAgentAdapter | None = None,
        a2a: A2AAgentAdapter | None = None,
    ) -> None:
        self._native = native or native_adapter
        self._external = external or ExternalHttpAgentAdapter()
        self._a2a = a2a or A2AAgentAdapter()

    async def dispatch(
        self,
        agent: AgentProfile,
        request: AgentExecutionRequest,
    ) -> AgentExecutionResult:
        if agent.protocol == AgentProtocol.SCUDERIA_NATIVE:
            return await self._native.execute(request)
        if agent.protocol == AgentProtocol.HTTP_REST:
            return await self._external.execute(request, agent=agent)
        if agent.protocol == AgentProtocol.A2A_V1:
            return await self._a2a.execute(request, agent=agent)
        return await self._native.execute(request)

    async def health_check(self, agent: AgentProfile) -> tuple[bool, str]:
        if agent.protocol == AgentProtocol.SCUDERIA_NATIVE:
            ok = await self._native.health_check(agent)
            return ok, "Native handler ready." if ok else "No native handler registered."
        if agent.protocol == AgentProtocol.HTTP_REST:
            ok = await self._external.health_check(agent)
            return ok, "HTTP endpoint reachable." if ok else "HTTP endpoint unreachable."
        if agent.protocol == AgentProtocol.A2A_V1:
            ok = await self._a2a.health_check(agent)
            return ok, "A2A agent card reachable." if ok else "A2A endpoint unreachable."
        if agent.protocol == AgentProtocol.HOST_SUBAGENT:
            return True, "Host-delegated agent managed by active AI platform."
        return False, f"Protocol '{agent.protocol.value}' requires a custom adapter check."
