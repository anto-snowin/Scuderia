# Scuderia Coordination Policies

## 1. DAG & Dependency Rules

- Every task key MUST be unique within a workflow and match `^[a-zA-Z][a-zA-Z0-9._-]*$`.
- Every dependency edge `(depends_on_task_id -> task_id)` MUST reference existing tasks in the same workflow.
- Self-dependencies and cycles are strictly forbidden.
- Use `artifact_barrier` when a downstream task requires specific versioned artifacts (`required_artifact_keys`).
- Use `approval_gate` when a human operator must sign off before execution resumes.

## 2. State Transitions

### Workflow States
`CREATED` → `PLANNING` → `READY` → `RUNNING` ⇄ `PAUSED` / `WAITING_FOR_APPROVAL` → `COMPLETED` | `FAILED` | `CANCELLED`

### Task States
`CREATED` → `BLOCKED` → `READY` → `ASSIGNED` → `RUNNING` → `COMPLETED` → `VERIFIED`
On failure: `RUNNING` → `FAILED` → `RETRYING` (only when retry budget remains AND retry safety passes) → `ASSIGNED` | `CANCELLED`

## 3. Safe Retry & Side-Effect Policy

- **Non-side-effecting tasks (`side_effecting: false`):** May retry up to `retry_policy.max_retries` with exponential backoff (`backoff_seconds`) on transient errors or timeouts.
- **Side-effecting tasks (`side_effecting: true`):** MUST NOT be retried blindly. Retry only when `allow_retry_side_effects: true` AND a verified `idempotency_key` guarantees safe deduplication, OR after explicit human approval.

## 4. Capability Matching & Least Privilege

- Match tasks only to `enabled: true` agents whose declared capabilities cover every item in `required_capabilities`.
- Respect each agent's `max_concurrency` limit.
- MCP integrations supply tools and contextual resources; never assign open-ended autonomous ownership to a tool-only record.

## 5. Conflict Resolution

When two parallel agents produce incompatible artifacts sharing the same logical key or contradictory decisions:
1. Pause dependent downstream tasks behind the barrier.
2. Emit a `conflict.detected` event and a `conflict_notice` message referencing both artifact versions.
3. Route reconciliation to a review/verification agent or escalate to human approval.
4. Emit `conflict.resolved` only once a single authoritative artifact version is verified.
