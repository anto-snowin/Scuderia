# Scuderia

**Different Agents. One Mission. Perfect Coordination.**

Scuderia is an open-source, hybrid AI agent coordination and synchronization platform inspired by a Formula 1 pit crew. Instead of another single-model chatbot or simple group chat, Scuderia acts as a universal coordination layer that lets independent AI agents collaborate, exchange artifacts, satisfy dependency barriers, and execute complex objectives as one unified system.

---

## Core Vision

Modern AI workflows span incompatible tools, model providers, and frameworks. Scuderia coordinates:

- **Host-provided AI agents** (subagents delegated through the current AI platform)
- **Native Scuderia-managed agents** (runtime-hosted workers implementing a standard execution interface)
- **External API-based agents** (HTTP/REST endpoints with secret-reference authentication)
- **A2A-compatible agents** (Agent2Agent interoperability)
- **MCP-enabled tools** (explicitly modeled as tools/resources, never confused with autonomous agents)
- **Custom adapters**

### Hybrid Execution Model

| Mode | Description | Backend Required? |
| :--- | :--- | :---: |
| **`host`** | Uses the AI host platform's native delegation and tool capabilities. | No |
| **`runtime`** | Connects to Scuderia's FastAPI backend for persistent workflows, agent registry, DAG scheduling, recovery, and SSE telemetry. | Yes |
| **`hybrid`** *(default)* | Detects runtime availability automatically, combining host delegation with runtime persistence and external agent coordination—falling back cleanly when offline. | Optional |

---

## System Architecture

Scuderia is organized around six separated logical layers:

1. **Layer 1 — User Interface (`frontend/`):** Next.js App Router command center with interactive 3D visualizations (Three.js, React Three Fiber, Drei), choreographed motion (GSAP, Anime.js, Lenis, Motion), and React Flow DAG editing.
2. **Layer 2 — Scuderia Agent Skill (`skills/scuderia/`):** Objective decomposition, dependency planning, delegation rules, output verification, and host-only execution instructions (`SKILL.md`).
3. **Layer 3 — Orchestration Engine (`backend/app/orchestration/`):** Workflow lifecycle, plan validation, agent registry, capability matching, concurrency-bounded task scheduling, DAG dependency barriers, conflict resolution, and recovery.
4. **Layer 4 — Communication & Synchronization (`backend/app/sync/`):** Agent-to-agent messaging, immutable database-backed event log, shared context snapshots, versioned artifacts, execution barriers, and Server-Sent Events (SSE).
5. **Layer 5 — Agent Execution (`backend/app/adapters/`):** Pluggable adapters implementing `AgentExecutionInterface`, `RuntimeAdapterContract`, and `HostExecutionAdapterContract`.
6. **Layer 6 — Data & Infrastructure (`backend/app/db/`, `backend/app/core/`, `infra/`):** SQLAlchemy async persistence (SQLite for local dev, PostgreSQL compatible), Alembic migrations, authentication/authorization, credential encryption, structured logging, and audit trails.

For detailed architectural documents, see:

- [Project Structure](docs/architecture/project-structure.md)
- [System Overview](docs/architecture/system-overview.md)
- [API Conventions](docs/architecture/api-conventions.md)
- [Environment Variables](docs/architecture/environment-variables.md)
- [Coding Standards](docs/architecture/coding-standards.md)
- [Shared Contracts](docs/architecture/contracts.md)

---

## Repository Layout

```text
Scuderia/
├── .agents/skills.json         # Workspace skill discovery pointing to skills/
├── .editorconfig               # Cross-OS formatting & line-ending rules
├── .env.example                # Unified environment variable reference
├── .gitignore                  # Comprehensive Git exclusions
├── contracts/                  # Single Source of Truth across UI, Runtime & Skill
│   ├── schemas/                # Canonical JSON Schema (Draft 2020-12) definitions
│   ├── typescript/             # Pure TypeScript types, enums & adapter interfaces
│   └── python/                 # Pure Pydantic v2 models & Protocol contracts
├── skills/scuderia/            # Layer 2: Distributable Scuderia Agent Skill
├── frontend/                   # Layer 1: Next.js + Three.js/R3F + React Flow Web UI
├── backend/                    # Layers 3–6: Modular FastAPI Runtime & Alembic migrations
├── docs/                       # Architecture specs, guides & API docs
├── infra/                      # Optional container & Compose definitions
├── scripts/                    # Cross-platform PowerShell & POSIX dev/check scripts
└── tests/e2e/                  # Cross-stack multi-agent E2E verification
```

---

## Prerequisites

- **Node.js** 22+ (tested with Node v24) and **npm**
- **Python** 3.12+
- **[uv](https://docs.astral.sh/uv/)** (recommended for fast, reproducible Python dependency management)
- **Git**

Works on Windows, macOS, and Linux. PowerShell scripts (`.ps1`) and POSIX shell scripts (`.sh`) are both provided under `scripts/`.

---

## Quick Start

### 1. Configure Environment Templates

```powershell
# Windows PowerShell
Copy-Item frontend\.env.example frontend\.env.local
Copy-Item backend\.env.example backend\.env
```

```bash
# macOS / Linux
cp frontend/.env.example frontend/.env.local
cp backend/.env.example backend/.env
```

> Never commit `.env` or `.env.local` files. Keep secrets exclusively in `backend/.env` with the `SCUDERIA_` prefix. Only public settings prefixed with `NEXT_PUBLIC_` belong in `frontend/.env.local`.

### 2. Install Dependencies

```powershell
# Backend runtime & shared Python contracts
cd backend
uv sync --all-groups

# Frontend web application
cd ..\frontend
npm install
```

### 3. Validate Contracts & Toolchain

```powershell
# Windows PowerShell (from repo root)
.\scripts\check.ps1
```

```bash
# macOS / Linux (from repo root)
./scripts/check.sh
```

### 4. Start Local Development

```powershell
# Hybrid mode (backend runtime + frontend command center)
.\scripts\dev.ps1 -Mode hybrid

# Host-only UI mode (no backend server required)
.\scripts\dev.ps1 -Mode host
```

---

## Shared Contracts

All layers exchange validated payloads defined in `contracts/`:

- `workflow.schema.json` — Workflow lifecycle (`CREATED`, `PLANNING`, `READY`, `RUNNING`, `PAUSED`, `WAITING_FOR_APPROVAL`, `COMPLETED`, `FAILED`, `CANCELLED`)
- `task.schema.json` — Task lifecycle (`CREATED`, `BLOCKED`, `READY`, `ASSIGNED`, `RUNNING`, `COMPLETED`, `FAILED`, `RETRYING`, `CANCELLED`, `VERIFIED`)
- `task-dependency.schema.json` — DAG dependency edges (`finish_to_start`, `artifact_barrier`, `approval_gate`)
- `agent-profile.schema.json` & `agent-capability.schema.json` — Agent registry entries & capability declarations
- `agent-execution.schema.json` — Standardized execution request/result envelopes & `AgentExecutionInterface`
- `agent-message.schema.json` — Auditable inter-agent communication messages
- `event.schema.json` — Sequence-numbered events for SSE replay and persistence
- `artifact.schema.json` — Versioned, checksummed artifacts exchanged between tasks
- `runtime-adapter.schema.json` & `host-adapter.schema.json` — Hybrid execution adapter contracts

Run `uv run python scripts/validate_contracts.py` from `backend/` after modifying any schema.

---

## API Overview (`/api/v1`)

- **Workflows:** `POST /workflows`, `GET /workflows`, `GET /workflows/{id}`, `POST /workflows/{id}/execute`, `POST /workflows/{id}/pause`, `POST /workflows/{id}/resume`, `POST /workflows/{id}/cancel`
- **Agents:** `POST /agents/register`, `GET /agents`, `GET /agents/{id}`, `PATCH /agents/{id}`, `DELETE /agents/{id}`
- **Tasks:** `GET /tasks`, `GET /tasks/{id}`, `POST /tasks/{id}/assign`, `POST /tasks/{id}/complete`
- **Messages & Events:** `POST /messages`, `GET /workflows/{id}/messages`, `GET /workflows/{id}/events` (SSE stream)
- **Health:** `GET /health`

---

## Security Principles

- No secrets, API keys, or tokens are ever bundled into the frontend.
- Agent registrations store `credential_ref` aliases only; sensitive credentials are encrypted server-side using `SCUDERIA_CREDENTIALS_KEY`.
- External agent outputs are treated as untrusted data and validated against strict schemas.
- Side-effecting tasks are never blindly retried (`allow_retry_side_effects: false` by default).
- Sensitive external actions require explicit human approval gates.

---

## Development Roadmap

Scuderia is built incrementally phase by phase:

- [x] **Phase 0 — Project Structure & Foundation** (`.gitignore`, config, lockfiles, 11 canonical contracts, architecture docs)
- [x] **Phase 1 — Frontend Foundation** (design system, navigation, 12-section landing page, Three.js/R3F hero, scroll & motion choreography)
- [x] **Phase 2 — Skill Foundation** (`SKILL.md`, coordination policies, portable DAG validator script, example workflows)
- [x] **Phase 3 — Backend Foundation** (FastAPI app, 14 SQLAlchemy models, Alembic config, auth, agent registry, workflow & task endpoints)
- [x] **Phase 4 — Orchestration Engine** (capability matching, DAG validation, concurrency-bounded scheduling, parallel execution waves)
- [x] **Phase 5 — Synchronization** (messaging, event log, shared context, checksummed versioned artifacts, execution barriers, SSE streaming)
- [x] **Phase 6 — Host & Runtime Integration** (runtime detection, host/native/external/A2A/MCP adapters, hybrid fallback)
- [x] **Phase 7 — Reliability** (timeout detection, safe side-effect-aware retries, conflict detection, recovery, approval gates)
- [x] **Phase 8 — Dashboard Integration** (real API v1 wiring across all command center pages, React Flow DAGs, SSE streams, auth settings, analytics)
- [x] **Phase 9 — Testing & Release** (unit, integration & 4-agent E2E tests, Apache-2.0 `LICENSE`, `CONTRIBUTING.md`, GitHub templates, CI & Docker)

---

## Contributing & License

Contributions are welcome! See [CONTRIBUTING.md](CONTRIBUTING.md) and `.github/` templates for guidelines.

Licensed under the [Apache License 2.0](LICENSE).
