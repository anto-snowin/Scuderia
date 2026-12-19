from __future__ import annotations

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.db.models import AgentModel, TaskAssignmentModel, TaskModel
from scuderia_contracts import AgentStatus, AgentType


class CapabilityMatcher:
    """Matches ready tasks to enabled autonomous agents honoring concurrency limits."""

    async def active_assignment_counts(self, session: AsyncSession) -> dict[str, int]:
        stmt = (
            select(TaskAssignmentModel.agent_id, func.count(TaskAssignmentModel.id))
            .where(TaskAssignmentModel.active.is_(True))
            .group_by(TaskAssignmentModel.agent_id)
        )
        rows = (await session.execute(stmt)).all()
        return {str(agent_id): int(count) for agent_id, count in rows}

    async def select_agent(
        self,
        session: AsyncSession,
        task: TaskModel,
        *,
        exclude_agent_ids: set[str] | None = None,
    ) -> AgentModel | None:
        excluded = exclude_agent_ids or set()
        required = set(task.required_capabilities)

        stmt = (
            select(AgentModel)
            .options(selectinload(AgentModel.capabilities))
            .where(AgentModel.enabled.is_(True))
        )
        agents = (await session.execute(stmt)).scalars().all()
        counts = await self.active_assignment_counts(session)

        candidates: list[tuple[float, AgentModel]] = []
        for agent in agents:
            if agent.id in excluded:
                continue
            # MCP tool records must not receive autonomous task ownership.
            if agent.agent_type == AgentType.MCP.value:
                continue
            if agent.status in (AgentStatus.OFFLINE.value, AgentStatus.FAILED.value):
                continue
            if counts.get(agent.id, 0) >= agent.max_concurrency:
                continue

            cap_map = {cap.name: cap for cap in agent.capabilities}
            if not required.issubset(cap_map.keys()):
                continue

            avg_conf = sum(cap_map[c].confidence_score for c in required) / len(required)
            preference_bonus = 2.0 if task.preferred_agent_id == agent.id else 0.0
            availability_bonus = 0.5 if agent.status == AgentStatus.AVAILABLE.value else 0.0
            load_penalty = counts.get(agent.id, 0) * 0.1
            score = preference_bonus + availability_bonus + avg_conf - load_penalty
            candidates.append((score, agent))

        if not candidates:
            return None

        candidates.sort(key=lambda item: (-item[0], item[1].id))
        return candidates[0][1]
