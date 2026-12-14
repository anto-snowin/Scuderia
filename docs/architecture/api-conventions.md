# API Versioning & Transport Conventions

## Base Path & Versioning

- All runtime HTTP endpoints are rooted under `/api/v1` (configured via `SCUDERIA_API_PREFIX`).
- Breaking contract changes increment the major path segment (`/api/v2`) and bump `schema_version` in `contracts/`.
- Additive, backward-compatible fields preserve `/api/v1`.

## Initial Endpoint Surface

- Workflows: `POST /api/v1/workflows`, `GET /api/v1/workflows`, `GET /api/v1/workflows/{id}`, `POST /api/v1/workflows/{id}/execute`, `POST /api/v1/workflows/{id}/pause`, `POST /api/v1/workflows/{id}/resume`, `POST /api/v1/workflows/{id}/cancel`
- Agents: `POST /api/v1/agents/register`, `GET /api/v1/agents`, `GET /api/v1/agents/{id}`, `PATCH /api/v1/agents/{id}`, `DELETE /api/v1/agents/{id}`
- Tasks: `GET /api/v1/tasks`, `GET /api/v1/tasks/{id}`, `POST /api/v1/tasks/{id}/assign`, `POST /api/v1/tasks/{id}/complete`
- Messaging & Events: `POST /api/v1/messages`, `GET /api/v1/workflows/{id}/messages`, `GET /api/v1/workflows/{id}/events` (SSE + history)
- Health: `GET /api/v1/health`

## Standard Error Envelope

All `4xx`/`5xx` JSON responses use a deterministic error structure:

```json
{
  "error": {
    "code": "WORKFLOW_CYCLE_DETECTED",
    "message": "Task dependency graph contains a cycle between task_a and task_b.",
    "retryable": false,
    "trace_id": "req_01J...",
    "details": {}
  }
}
```

## Server-Sent Events (SSE)

- Live workflow updates stream from `GET /api/v1/workflows/{id}/events` using `text/event-stream`.
- Each SSE frame sets `id: <sequence_number>`, `event: <event_type>`, and JSON `data` conforming to `contracts/schemas/event.schema.json`.
- Clients pass `Last-Event-ID` (or `?after_sequence=`) to resume streams without missing or duplicating events.

## Idempotency & Security Headers

- State-mutating task completion and dispatch endpoints honor `Idempotency-Key` headers (or `task.idempotency_key`) to prevent duplicate side effects.
- Protected endpoints require `Authorization: Bearer <token>` when `SCUDERIA_AUTH_ENABLED=true`.
- Agent responses never leak raw `credential_ref` secrets.
