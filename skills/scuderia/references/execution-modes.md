# Execution Modes & Hybrid Fallback

Scuderia supports three execution modes sharing the exact same `contracts/schemas/` definitions.

## 1. Runtime Detection

Probe `GET <api_base_url>/api/v1/health` with a short timeout (e.g., 3 seconds):
- **Reachable (`healthy`):** Runtime persistence, external/native/A2A agent dispatch, and SSE telemetry are available.
- **Unreachable or degraded:** Fall back gracefully to Host mode (when running in `hybrid` mode) or surface an explicit unavailable status (when strictly pinned to `runtime` mode).

## 2. Host Execution Mode (`host`)

- Uses the current AI platform's native subagent delegation and tool capabilities.
- Runs parallel independent tasks concurrently up to the host's safe concurrency ceiling.
- Tracks task status, handoff summaries, and artifact paths inside the session or local workspace.
- Requires zero backend infrastructure.

## 3. Runtime Execution Mode (`runtime`)

- Submits the validated workflow JSON to `POST /api/v1/workflows`.
- Executes via `POST /api/v1/workflows/{id}/execute`.
- Uses the backend scheduler, DAG barriers, retry/recovery manager, SQLAlchemy persistence, and SSE event stream (`GET /api/v1/workflows/{id}/events`).

## 4. Hybrid Execution Mode (`hybrid`, default)

- Checks runtime health first.
- If reachable, persists the workflow and event history in the runtime while assigning host-only tasks to the active AI host and external/native/A2A tasks to the runtime adapters.
- If the runtime becomes unavailable mid-mission, logs the degradation clearly and continues host-capable tasks without silently dropping state.
