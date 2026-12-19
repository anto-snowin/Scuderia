from __future__ import annotations

from dataclasses import dataclass

from app.db.models import TaskModel


@dataclass(frozen=True)
class RecoveryDecision:
    should_retry: bool
    reason: str
    backoff_seconds: float
    reassign: bool


class RecoveryManager:
    """Enforces bounded, side-effect-safe retry and reassignment policies."""

    def evaluate_failure(
        self,
        task: TaskModel,
        *,
        retryable_error: bool,
        failed_agent_id: str | None = None,
    ) -> RecoveryDecision:
        if not retryable_error:
            return RecoveryDecision(
                should_retry=False,
                reason="Error marked non-retryable.",
                backoff_seconds=0.0,
                reassign=False,
            )

        if task.attempt_count > task.max_retries:
            return RecoveryDecision(
                should_retry=False,
                reason=f"Retry budget exhausted ({task.attempt_count - 1}/{task.max_retries}).",
                backoff_seconds=0.0,
                reassign=False,
            )

        # Critical safety invariant: never blindly retry side-effecting tasks.
        if task.side_effecting and not (task.allow_retry_side_effects and task.idempotency_key):
            return RecoveryDecision(
                should_retry=False,
                reason=(
                    "Side-effecting task cannot be retried automatically without "
                    "allow_retry_side_effects=true and an idempotency_key."
                ),
                backoff_seconds=0.0,
                reassign=False,
            )

        backoff = min(60.0, task.backoff_seconds * (2 ** max(0, task.attempt_count - 1)))
        return RecoveryDecision(
            should_retry=True,
            reason=f"Safe retry {task.attempt_count}/{task.max_retries} approved.",
            backoff_seconds=backoff,
            reassign=bool(failed_agent_id),
        )
