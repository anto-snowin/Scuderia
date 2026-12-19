"""Portable Scuderia workflow & DAG validator for host-only and CI execution.

Uses Python standard library only so the Scuderia Agent Skill remains runnable
without installing backend runtime dependencies.
"""

from __future__ import annotations

import argparse
import json
import sys
from collections import defaultdict, deque
from pathlib import Path
from typing import Any

VALID_EXECUTION_MODES = {"host", "runtime", "hybrid"}
VALID_PRIORITIES = {"low", "normal", "high", "critical"}
VALID_WORKFLOW_STATUSES = {
    "CREATED",
    "PLANNING",
    "READY",
    "RUNNING",
    "PAUSED",
    "WAITING_FOR_APPROVAL",
    "COMPLETED",
    "FAILED",
    "CANCELLED",
}
VALID_TASK_STATUSES = {
    "CREATED",
    "BLOCKED",
    "READY",
    "ASSIGNED",
    "RUNNING",
    "COMPLETED",
    "FAILED",
    "RETRYING",
    "CANCELLED",
    "VERIFIED",
}
VALID_DEPENDENCY_TYPES = {"finish_to_start", "artifact_barrier", "approval_gate"}


def validate_workflow(workflow: dict[str, Any]) -> tuple[list[str], list[str], list[list[str]]]:
    """Validate workflow semantics, safety policies, and DAG acyclicity.

    Returns:
        (errors, warnings, execution_levels)
    """
    errors: list[str] = []
    warnings: list[str] = []

    required_fields = (
        "schema_version",
        "id",
        "title",
        "objective",
        "execution_mode",
        "status",
        "priority",
        "tasks",
        "dependencies",
    )
    for field in required_fields:
        if field not in workflow:
            errors.append(f"Missing required workflow field: {field}")

    if workflow.get("execution_mode") not in VALID_EXECUTION_MODES:
        errors.append(f"Invalid execution_mode: {workflow.get('execution_mode')!r}")
    if workflow.get("status") not in VALID_WORKFLOW_STATUSES:
        errors.append(f"Invalid workflow status: {workflow.get('status')!r}")
    if workflow.get("priority") not in VALID_PRIORITIES:
        errors.append(f"Invalid workflow priority: {workflow.get('priority')!r}")

    tasks = workflow.get("tasks", [])
    dependencies = workflow.get("dependencies", [])

    if not isinstance(tasks, list) or len(tasks) == 0:
        errors.append("Workflow must define at least one task.")
        return errors, warnings, []

    task_ids: set[str] = set()
    task_keys: set[str] = set()
    id_to_key: dict[str, str] = {}

    for idx, task in enumerate(tasks):
        tid = task.get("id")
        tkey = task.get("key")
        if not tid:
            errors.append(f"Task[{idx}] missing id")
            continue
        if not tkey:
            errors.append(f"Task[{idx}] missing key")
            continue
        if tid in task_ids:
            errors.append(f"Duplicate task id: {tid}")
        if tkey in task_keys:
            errors.append(f"Duplicate task key: {tkey}")
        task_ids.add(tid)
        task_keys.add(tkey)
        id_to_key[tid] = tkey

        if task.get("status") not in VALID_TASK_STATUSES:
            errors.append(f"Task '{tkey}' has invalid status: {task.get('status')!r}")
        if not task.get("required_capabilities"):
            errors.append(f"Task '{tkey}' must declare at least one required capability.")

        retry = task.get("retry_policy") or {}
        if (
            task.get("side_effecting")
            and retry.get("allow_retry_side_effects")
            and not task.get("idempotency_key")
        ):
            warnings.append(
                f"Task '{tkey}' enables side-effect retries without an idempotency_key."
            )

    in_degree: dict[str, int] = {tid: 0 for tid in task_ids}
    adjacency: dict[str, list[str]] = defaultdict(list)

    for idx, dep in enumerate(dependencies):
        src = dep.get("depends_on_task_id")
        dst = dep.get("task_id")
        dep_type = dep.get("dependency_type")

        if dep_type not in VALID_DEPENDENCY_TYPES:
            errors.append(f"Dependency[{idx}] has invalid type: {dep_type!r}")
        if src not in task_ids:
            errors.append(f"Dependency[{idx}] references missing prerequisite task: {src!r}")
            continue
        if dst not in task_ids:
            errors.append(f"Dependency[{idx}] references missing downstream task: {dst!r}")
            continue
        if src == dst:
            errors.append(f"Self-dependency detected on task '{id_to_key[src]}'.")
            continue

        adjacency[src].append(dst)
        in_degree[dst] += 1

    if errors:
        return errors, warnings, []

    # Kahn's algorithm grouped into parallel execution waves
    queue: deque[str] = deque(tid for tid, deg in in_degree.items() if deg == 0)
    visited = 0
    levels: list[list[str]] = []

    while queue:
        wave_size = len(queue)
        wave_keys: list[str] = []
        for _ in range(wave_size):
            node = queue.popleft()
            visited += 1
            wave_keys.append(id_to_key[node])
            for nxt in adjacency[node]:
                in_degree[nxt] -= 1
                if in_degree[nxt] == 0:
                    queue.append(nxt)
        levels.append(sorted(wave_keys))

    if visited != len(task_ids):
        errors.append("Circular dependency detected in workflow task DAG.")
        return errors, warnings, []

    return errors, warnings, levels


def main() -> int:
    parser = argparse.ArgumentParser(description="Validate a Scuderia workflow JSON file.")
    parser.add_argument("workflow_path", type=Path, help="Path to workflow JSON file")
    args = parser.parse_args()

    if not args.workflow_path.is_file():
        print(f"ERROR: File not found: {args.workflow_path}", file=sys.stderr)
        return 1

    data = json.loads(args.workflow_path.read_text(encoding="utf-8"))
    errors, warnings, levels = validate_workflow(data)

    for warn in warnings:
        print(f"WARNING: {warn}")

    if errors:
        for err in errors:
            print(f"ERROR: {err}", file=sys.stderr)
        return 1

    print(f"VALID workflow '{data['title']}' ({len(data['tasks'])} tasks, {len(levels)} waves)")
    for idx, wave in enumerate(levels, start=1):
        parallel_tag = " [parallel]" if len(wave) > 1 else ""
        print(f"  Wave {idx}{parallel_tag}: {', '.join(wave)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
