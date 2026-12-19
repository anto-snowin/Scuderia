from __future__ import annotations

from collections import defaultdict, deque

from app.core.exceptions import CycleDetectedError, ValidationDomainError


class DependencyManager:
    """Validates workflow DAG integrity and computes parallel execution waves."""

    def validate_and_sort(
        self,
        task_keys: list[str],
        edges: list[tuple[str, str]],
    ) -> list[list[str]]:
        """Validate edges (prerequisite_key -> dependent_key) and return topological waves."""
        unique_keys = set(task_keys)
        if len(unique_keys) != len(task_keys):
            raise ValidationDomainError("Workflow contains duplicate task keys.")
        if not unique_keys:
            raise ValidationDomainError("Workflow must define at least one task.")

        in_degree: dict[str, int] = {key: 0 for key in unique_keys}
        adjacency: dict[str, list[str]] = defaultdict(list)
        seen_edges: set[tuple[str, str]] = set()

        for prereq, dependent in edges:
            if prereq not in unique_keys:
                raise ValidationDomainError(
                    f"Dependency references unknown prerequisite task '{prereq}'."
                )
            if dependent not in unique_keys:
                raise ValidationDomainError(
                    f"Dependency references unknown dependent task '{dependent}'."
                )
            if prereq == dependent:
                raise CycleDetectedError(f"Self-dependency detected on task '{prereq}'.")
            if (prereq, dependent) in seen_edges:
                continue
            seen_edges.add((prereq, dependent))
            adjacency[prereq].append(dependent)
            in_degree[dependent] += 1

        queue: deque[str] = deque(sorted(k for k, deg in in_degree.items() if deg == 0))
        visited = 0
        waves: list[list[str]] = []

        while queue:
            wave_size = len(queue)
            wave: list[str] = []
            for _ in range(wave_size):
                current = queue.popleft()
                visited += 1
                wave.append(current)
                for nxt in sorted(adjacency[current]):
                    in_degree[nxt] -= 1
                    if in_degree[nxt] == 0:
                        queue.append(nxt)
            waves.append(wave)

        if visited != len(unique_keys):
            raise CycleDetectedError("Workflow dependency graph contains a cycle.")

        return waves
