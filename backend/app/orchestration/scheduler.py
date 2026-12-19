from __future__ import annotations

from app.db.models import TaskModel
from scuderia_contracts import Priority, TaskStatus

PRIORITY_RANK: dict[str, int] = {
    Priority.CRITICAL.value: 0,
    Priority.HIGH.value: 1,
    Priority.NORMAL.value: 2,
    Priority.LOW.value: 3,
}


class TaskScheduler:
    """Orders ready tasks by priority while enforcing workflow concurrency limits."""

    def select_batch(
        self,
        tasks: list[TaskModel],
        *,
        max_parallel_tasks: int,
    ) -> list[TaskModel]:
        in_flight = sum(
            1 for t in tasks if t.status in (TaskStatus.ASSIGNED.value, TaskStatus.RUNNING.value)
        )
        available_slots = max(0, max_parallel_tasks - in_flight)
        if available_slots == 0:
            return []

        ready = [t for t in tasks if t.status == TaskStatus.READY.value]
        ready.sort(
            key=lambda t: (
                PRIORITY_RANK.get(t.priority, 2),
                t.created_at,
                t.key,
            )
        )
        return ready[:available_slots]
