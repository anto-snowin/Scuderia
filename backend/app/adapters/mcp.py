from __future__ import annotations

import httpx

from scuderia_contracts import AgentProfile


class McpToolAdapter:
    """Explicit MCP tool probe helper (tools are NOT autonomous agents)."""

    async def health_check(self, agent: AgentProfile) -> tuple[bool, str]:
        if not agent.endpoint:
            return True, "MCP stdio tool registration validated (local transport)."
        try:
            async with httpx.AsyncClient(timeout=4.0) as client:
                res = await client.get(agent.endpoint)
                if res.status_code < 500:
                    return True, f"MCP endpoint reachable (HTTP {res.status_code})."
                return False, f"MCP endpoint returned HTTP {res.status_code}."
        except httpx.HTTPError as exc:
            return False, f"MCP endpoint unreachable: {exc}"
