from __future__ import annotations

import pytest
from app.core.exceptions import (
    CycleDetectedError,
    InvalidStateTransitionError,
    ValidationDomainError,
)
from app.db.models import TaskModel
from app.orchestration.dependencies import DependencyManager
from app.orchestration.recovery import RecoveryManager
from app.orchestration.state_machine import ensure_task_transition, ensure_workflow_transition

from scuderia_contracts import TaskStatus, WorkflowStatus


@pytest.mark.unit
def test_valid_dag_parallel_waves() -> None:
    mgr = DependencyManager()
    waves = mgr.validate_and_sort(
        ["research", "architecture", "frontend", "backend", "review"],
        [
            ("research", "architecture"),
            ("architecture", "frontend"),
            ("architecture", "backend"),
            ("frontend", "review"),
            ("backend", "review"),
        ],
    )
    assert waves == [
        ["research"],
        ["architecture"],
        ["backend", "frontend"],
        ["review"],
    ]


@pytest.mark.unit
def test_cycle_detection_rejects_loop() -> None:
    mgr = DependencyManager()
    with pytest.raises(CycleDetectedError):
        mgr.validate_and_sort(["a", "b", "c"], [("a", "b"), ("b", "c"), ("c", "a")])


@pytest.mark.unit
def test_self_dependency_rejected() -> None:
    mgr = DependencyManager()
    with pytest.raises(CycleDetectedError):
        mgr.validate_and_sort(["a"], [("a", "a")])


@pytest.mark.unit
def test_missing_dependency_rejected() -> None:
    mgr = DependencyManager()
    with pytest.raises(ValidationDomainError):
        mgr.validate_and_sort(["a"], [("ghost", "a")])


@pytest.mark.unit
def test_state_machine_rejects_invalid_transitions() -> None:
    ensure_workflow_transition(WorkflowStatus.CREATED, WorkflowStatus.READY)
    with pytest.raises(InvalidStateTransitionError):
        ensure_workflow_transition(WorkflowStatus.COMPLETED, WorkflowStatus.RUNNING)

    ensure_task_transition(TaskStatus.RUNNING, TaskStatus.COMPLETED)
    with pytest.raises(InvalidStateTransitionError):
        ensure_task_transition(TaskStatus.VERIFIED, TaskStatus.RUNNING)


@pytest.mark.unit
def test_recovery_blocks_blind_side_effect_retry() -> None:
    mgr = RecoveryManager()
    task = TaskModel(
        id="t1",
        workflow_id="w1",
        key="deploy",
        title="Deploy",
        description="Deploy prod",
        status=TaskStatus.RUNNING.value,
        priority="high",
        required_capabilities=["ops.deploy"],
        execution_mode="runtime",
        side_effecting=True,
        allow_retry_side_effects=False,
        idempotency_key=None,
        max_retries=3,
        backoff_seconds=1.0,
        attempt_count=1,
    )
    decision = mgr.evaluate_failure(task, retryable_error=True, failed_agent_id="a1")
    assert decision.should_retry is False
    assert "Side-effecting" in decision.reason


@pytest.mark.unit
def test_recovery_allows_safe_retry_with_reassignment() -> None:
    mgr = RecoveryManager()
    task = TaskModel(
        id="t2",
        workflow_id="w1",
        key="research",
        title="Research",
        description="Read docs",
        status=TaskStatus.RUNNING.value,
        priority="normal",
        required_capabilities=["research.analysis"],
        execution_mode="runtime",
        side_effecting=False,
        allow_retry_side_effects=False,
        max_retries=2,
        backoff_seconds=1.0,
        attempt_count=1,
    )
    decision = mgr.evaluate_failure(task, retryable_error=True, failed_agent_id="a1")
    assert decision.should_retry is True
    assert decision.reassign is True
    assert decision.backoff_seconds == 1.0
