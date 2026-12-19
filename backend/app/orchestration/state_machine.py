from __future__ import annotations

from app.core.exceptions import InvalidStateTransitionError
from scuderia_contracts import TaskStatus, WorkflowStatus

ALLOWED_WORKFLOW_TRANSITIONS: dict[WorkflowStatus, set[WorkflowStatus]] = {
    WorkflowStatus.CREATED: {
        WorkflowStatus.PLANNING,
        WorkflowStatus.READY,
        WorkflowStatus.WAITING_FOR_APPROVAL,
        WorkflowStatus.CANCELLED,
    },
    WorkflowStatus.PLANNING: {
        WorkflowStatus.READY,
        WorkflowStatus.FAILED,
        WorkflowStatus.CANCELLED,
    },
    WorkflowStatus.READY: {
        WorkflowStatus.RUNNING,
        WorkflowStatus.WAITING_FOR_APPROVAL,
        WorkflowStatus.CANCELLED,
    },
    WorkflowStatus.RUNNING: {
        WorkflowStatus.PAUSED,
        WorkflowStatus.WAITING_FOR_APPROVAL,
        WorkflowStatus.COMPLETED,
        WorkflowStatus.FAILED,
        WorkflowStatus.CANCELLED,
    },
    WorkflowStatus.PAUSED: {
        WorkflowStatus.RUNNING,
        WorkflowStatus.CANCELLED,
    },
    WorkflowStatus.WAITING_FOR_APPROVAL: {
        WorkflowStatus.READY,
        WorkflowStatus.RUNNING,
        WorkflowStatus.FAILED,
        WorkflowStatus.CANCELLED,
    },
    WorkflowStatus.COMPLETED: set(),
    WorkflowStatus.FAILED: {WorkflowStatus.READY},
    WorkflowStatus.CANCELLED: set(),
}

ALLOWED_TASK_TRANSITIONS: dict[TaskStatus, set[TaskStatus]] = {
    TaskStatus.CREATED: {
        TaskStatus.BLOCKED,
        TaskStatus.READY,
        TaskStatus.CANCELLED,
    },
    TaskStatus.BLOCKED: {
        TaskStatus.READY,
        TaskStatus.CANCELLED,
    },
    TaskStatus.READY: {
        TaskStatus.ASSIGNED,
        TaskStatus.RUNNING,
        TaskStatus.CANCELLED,
    },
    TaskStatus.ASSIGNED: {
        TaskStatus.RUNNING,
        TaskStatus.READY,
        TaskStatus.CANCELLED,
    },
    TaskStatus.RUNNING: {
        TaskStatus.COMPLETED,
        TaskStatus.VERIFIED,
        TaskStatus.FAILED,
        TaskStatus.CANCELLED,
    },
    TaskStatus.FAILED: {
        TaskStatus.RETRYING,
        TaskStatus.CANCELLED,
    },
    TaskStatus.RETRYING: {
        TaskStatus.ASSIGNED,
        TaskStatus.READY,
        TaskStatus.FAILED,
        TaskStatus.CANCELLED,
    },
    TaskStatus.COMPLETED: {
        TaskStatus.VERIFIED,
    },
    TaskStatus.VERIFIED: set(),
    TaskStatus.CANCELLED: set(),
}


def ensure_workflow_transition(current: WorkflowStatus, target: WorkflowStatus) -> None:
    if current == target:
        return
    if target not in ALLOWED_WORKFLOW_TRANSITIONS[current]:
        raise InvalidStateTransitionError("workflow", current.value, target.value)


def ensure_task_transition(current: TaskStatus, target: TaskStatus) -> None:
    if current == target:
        return
    if target not in ALLOWED_TASK_TRANSITIONS[current]:
        raise InvalidStateTransitionError("task", current.value, target.value)
