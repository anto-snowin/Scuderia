# Scuderia Project Structure

Scuderia separates coordination intelligence, user interface, shared contracts, execution runtime, and infrastructure into cohesive top-level directories without premature microservices or duplicate modules.

## Complete Repository Tree

```text
Scuderia/
├── .gitignore                          # Git exclusions (created before any source code)
├── .editorconfig                       # Cross-OS formatting & line-ending rules
├── .env.example                        # Unified environment variable reference
├── .agents/
│   └── skills.json                     # Workspace skill discovery pointing to `skills/`
├── contracts/                          # Single Source of Truth: schemas, TS types, Python contracts
│   ├── schemas/                        # Canonical JSON Schema (Draft 2020-12) definitions
│   ├── typescript/                     # Pure TypeScript types, enums & adapter interfaces
│   └── python/                         # Pure Pydantic v2 models & Protocol contracts
├── skills/
│   └── scuderia/                       # Layer 2: Distributable Scuderia Agent Skill
│       ├── SKILL.md                    # Coordination policy & decomposition instructions
│       ├── references/                 # Detailed schemas, execution modes, delegation rules
│       ├── examples/                   # Reference workflow decompositions (DAG, parallel, recovery)
│       └── scripts/                    # Portable validation helpers for host-only execution
├── frontend/                           # Layer 1: Next.js + Three.js/R3F + React Flow Web UI
│   ├── .env.example
│   ├── package.json
│   ├── package-lock.json
│   ├── tsconfig.json
│   ├── next.config.ts
│   ├── postcss.config.mjs
│   ├── eslint.config.mjs
│   ├── .prettierrc.json
│   ├── vitest.config.ts
│   ├── playwright.config.ts
│   ├── public/                         # Static assets, fonts, textures, icons
│   └── src/
│       ├── app/                        # Next.js App Router pages ((marketing) + (platform))
│       ├── components/                 # Reusable design system primitives, shell, motion
│       ├── scenes/                     # Three.js / React Three Fiber 3D scenes & particles
│       ├── features/                   # Domain UI modules (DAG builder, agent registry, live feed)
│       ├── lib/                        # API v1 client, SSE subscriber, host/runtime bridge
│       ├── hooks/                      # Custom hooks (reduced-motion, lenis, live stream)
│       └── styles/                     # Tailwind v4 design tokens (deep black, graphite, racing red)
├── backend/                            # Layers 3–6: Modular FastAPI Orchestration & Sync Runtime
│   ├── .env.example
│   ├── pyproject.toml
│   ├── uv.lock
│   ├── .python-version
│   ├── alembic.ini
│   ├── alembic/versions/               # Committed SQLite/PostgreSQL schema migrations
│   ├── app/
│   │   ├── main.py                     # FastAPI entrypoint, middleware & router registration
│   │   ├── core/                       # Settings, structured logging, security/auth, exceptions
│   │   ├── db/                         # SQLAlchemy async engine, ORM models, repositories
│   │   ├── schemas/                    # API v1 request/response DTOs
│   │   ├── api/v1/                     # REST & SSE endpoints
│   │   ├── orchestration/              # Layer 3: Orchestrator, planner, scheduler, DAG, registry, matcher, conflict, recovery
│   │   ├── sync/                       # Layer 4: Messaging, sync engine, event manager, context, artifacts
│   │   └── adapters/                   # Layer 5: Host, native, external REST, A2A, MCP execution adapters
│   └── tests/                          # Unit, integration, and backend E2E tests
├── tests/
│   └── e2e/                            # Cross-stack & 4-agent end-to-end verification suites
├── docs/
│   ├── architecture/                   # System design, structure, API, coding, env conventions
│   ├── guides/                         # Setup, Skill installation, Runtime, Integration guides
│   └── api/                            # API v1 reference documentation
├── infra/
│   ├── docker/                         # Optional container build definitions
│   └── compose.yaml                    # Optional local stack composition
├── scripts/                            # Cross-platform Windows PowerShell & POSIX helper scripts
└── .github/                            # Issue templates and CI workflows
```

---

## Major Directory Responsibilities & Communication

### 1. `contracts/` — Shared System Contracts (Single Source of Truth)
- **Responsibility:** Defines canonical schemas, enums, data envelopes, and adapter protocols (`Workflow`, `Task`, `TaskDependency`, `AgentProfile`, `AgentCapability`, `AgentExecution`, `AgentMessage`, `ScuderiaEvent`, `Artifact`, `RuntimeAdapterContract`, `HostExecutionAdapterContract`).
- **Why it exists:** Ensures the Agent Skill, Frontend UI, and Backend Runtime speak the exact same data shapes and state machines without duplicating or drifting definitions.
- **What belongs inside:** JSON Schema Draft 2020-12 files (`contracts/schemas/`), pure TypeScript interfaces (`contracts/typescript/`), and pure Pydantic v2 models + `Protocol` contracts (`contracts/python/scuderia_contracts/`). No application business logic belongs here.
- **Communication:** Imported directly at compile/typecheck time by `frontend/` via `@contracts/*`, installed in editable mode by `backend/` as `scuderia-contracts`, and referenced by `skills/scuderia/`.

### 2. `skills/scuderia/` (and `.agents/skills.json`) — Layer 2: Scuderia Agent Skill
- **Responsibility:** Teaches host AI agents how to decompose user objectives into valid DAG plans, enforce delegation and approval policies, run host-only workflows, and synchronize with the optional Scuderia runtime.
- **Why it exists:** Enables **Host Execution Mode** so Scuderia remains immediately useful even when no backend server is running, while keeping plan structures 100% compatible with Runtime/Hybrid execution.
- **What belongs inside:** `SKILL.md`, `references/`, `examples/`, and portable host validation `scripts/`.
- **Communication:** Registered via `.agents/skills.json` for zero-duplication workspace discovery. Produces workflow/task plans conforming to `contracts/schemas/` and optionally delegates persistence/events to `backend/` over `/api/v1`.

### 3. `frontend/` — Layer 1: User Interface & 3D Operations Command Center
- **Responsibility:** Renders the cinematic 3D landing experience and operational command center (Dashboard, Agent Registry, React Flow Workflow Builder, Live Execution Center, Workflow Details, Communication Center, Analytics, Settings).
- **Why it exists:** Isolates browser rendering, WebGL/Three.js scenes, smooth scrolling, and client state from backend runtime concerns while protecting the bundle from server secrets.
- **What belongs inside:** Next.js App Router pages, UI components, Three.js/R3F scenes, React Flow DAG graph views, SSE client, host/runtime detection bridge, and Vitest/Playwright tests.
- **Communication:** Talks exclusively to `backend/app/api/v1` via typed HTTP + Server-Sent Events (SSE) when Runtime/Hybrid mode is connected, and degrades gracefully to Host/Local-inspection mode using `RuntimeAdapterContract` and `HostExecutionAdapterContract` when offline.

### 4. `backend/` — Layers 3–6: Modular FastAPI Runtime
- **Responsibility:** Runs the single deployable Python runtime providing orchestration, scheduling, DAG dependency barriers, synchronization, artifact tracking, agent registry, adapter dispatch, security, and database persistence.
- **Why it exists:** Keeps all backend coordination logic in one clean, transactional modular monolith instead of premature microservices.
- **Internal module boundaries:**
  - `app/core/`: Settings (`SCUDERIA_*`), structured logging (`structlog`), JWT/credential encryption, rate limiting, exception handlers.
  - `app/db/`: SQLAlchemy async models (`Users`, `Workflows`, `Agents`, `AgentCapabilities`, `Tasks`, `TaskDependencies`, `TaskAssignments`, `TaskAttempts`, `AgentMessages`, `Artifacts`, `Events`, `ContextSnapshots`, `Approvals`, `AuditLogs`), repositories, transactional unit-of-work, and `alembic/` migrations.
  - `app/api/v1/` & `app/schemas/`: Versioned REST & SSE endpoints and API DTO validation.
  - `app/orchestration/`: Workflow Orchestrator, Plan Validator, Capability Matcher, Task Scheduler, Dependency Manager (DAG + cycle checks), Conflict Resolver, Recovery Manager.
  - `app/sync/`: Communication Manager, Synchronization Engine, Event Manager (DB-backed + SSE broadcast), Shared Context Snapshots, Artifact Manager.
  - `app/adapters/`: Pluggable `AgentExecutionInterface` implementations for `host`, `native`, `external` HTTP, `a2a`, `mcp`, and `custom` agents.
- **Communication:** Exposes `/api/v1` REST and SSE streams to `frontend/` and `skills/scuderia/`. Dispatches outbound agent invocations through `app/adapters/` while persisting state transitions transactionally in `app/db/`.

### 5. `tests/` — Cross-Stack Verification
- **Responsibility:** Holds full-stack and 4-agent end-to-end verification tests (Research, Architecture, Development, Review) verifying parallel execution, DAG barriers, artifact sharing, simulated failures, and safe recovery.
- **Why it exists:** Validates frontend, backend, contracts, and skill behavior together beyond isolated module tests.

### 6. `docs/`, `infra/`, `scripts/` — Documentation, Deployment & Tooling
- **Responsibility:** `docs/` stores architecture specs, API docs, and open-source guides; `infra/` stores optional Docker/Compose setup; `scripts/` provides cross-platform Windows PowerShell and POSIX launch/validation scripts.
- **Why it exists:** Keeps operational tooling and documentation out of application source trees.
