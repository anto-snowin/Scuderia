# Scuderia System Architecture Overview

Scuderia is a universal AI agent coordination and synchronization platform built around six strictly separated logical layers and three execution modes.

## Six Logical Layers

1. **Layer 1 — User Interface (`frontend/`):** Interactive 3D mission-control experience, DAG builder, live execution telemetry, communication audit logs, and analytics.
2. **Layer 2 — Scuderia Agent Skill (`skills/scuderia/`):** Objective decomposition, dependency planning, delegation rules, output verification, and host-platform coordination.
3. **Layer 3 — Orchestration Engine (`backend/app/orchestration/`):** Workflow lifecycle, validated plan ingestion, capability matching, concurrency-bounded task scheduling, DAG barriers, conflict resolution, and recovery.
4. **Layer 4 — Communication & Synchronization (`backend/app/sync/`):** Agent-to-agent messaging, immutable event streams, shared context snapshots, versioned artifact exchange, and multi-input execution barriers.
5. **Layer 5 — Agent Execution (`backend/app/adapters/` + Host Bridge):** Unified execution interface across Host subagents, Scuderia native agents, External HTTP APIs, A2A agents, MCP tools, and custom adapters.
6. **Layer 6 — Data & Infrastructure (`backend/app/db/`, `backend/app/core/`, `infra/`):** Transactional persistence (SQLite for local dev, PostgreSQL compatible), migrations, auth, credential protection, audit logs, and metrics.

## Hybrid Execution Model

| Mode | Behavior | When Used |
| :--- | :--- | :--- |
| `host` | Delegates directly via the AI host's subagent and tool mechanisms without requiring a live backend runtime. | Quick local sessions, offline IDE workflows, zero-backend setups. |
| `runtime` | Persists workflows, coordinates external/native/A2A agents, manages retries/recovery, and streams SSE events via the FastAPI runtime. | Persistent multi-agent operations, external APIs, live command center monitoring. |
| `hybrid` *(default)* | Detects runtime health automatically: pairs host delegation with runtime persistence, event synchronization, and external agent dispatch, falling back safely to host mode if the runtime is unavailable. | Default day-to-day operation across IDE hosts and the Web Command Center. |
