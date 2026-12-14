# Shared Coding Standards

## Cross-Language Principles

1. **Contract-First:** Any workflow, task, agent, message, event, or artifact shape change starts in `contracts/schemas/` and updates `contracts/typescript/` and `contracts/python/` together.
2. **Explicit State Machines:** Workflow and task states transition exclusively through validated state-transition guards inside database transactions.
3. **Zero Fake Functionality:** Every rendered UI control binds to real state, real host delegation, or real runtime endpoints. Demo data must be explicitly labeled and opt-in (`NEXT_PUBLIC_ENABLE_DEMO_DATA`).
4. **Windows Compatibility:** Use `pathlib.Path` / `path.join`, avoid POSIX-only shell assumptions in scripts, and preserve `.editorconfig` line-ending rules.

## Frontend Standards (`frontend/`)

- **TypeScript:** Strict mode (`strict: true`, `noUncheckedIndexedAccess: true`), no `any` escapes without justification, shared contracts imported via `@contracts`.
- **Styling & Visual Direction:** Deep black / graphite / charcoal surfaces with selective racing red (`#E10600`-family) and warm white / metallic silver hierarchy. Avoid noisy neon gradients.
- **3D & Animation Separation of Concerns:**
  - `Three.js` + `@react-three/fiber` + `@react-three/drei`: 3D hero scene, instanced particles, shaders, camera rig, WebGL fallback & `prefers-reduced-motion` support.
  - `Lenis`: Smooth document scroll management only (never fight native overflow inside modals/drawers).
  - `GSAP`: Scroll-triggered section choreography and camera scroll-links.
  - `Anime.js`: Coordinated UI timelines, telemetry counters, staggered reveals.
  - `Motion`: React component mount/unmount, layout transitions, drawers, and modals.
- **Performance:** Use `InstancedMesh` for particles/nodes, lazy-load heavy 3D canvases, minimize React re-renders during `useFrame`, and always offer reduced-motion and non-WebGL fallbacks.

## Backend Standards (`backend/`)

- **Python 3.12+:** Strict static typing (`mypy --strict`), `ruff` formatting and lint compliance, `from __future__ import annotations` where helpful.
- **Async First:** Non-blocking SQLAlchemy async sessions and `httpx.AsyncClient` calls with explicit timeouts.
- **Security:** Treat external agent outputs as untrusted data; validate against contracts; enforce capability boundaries and human approvals for side-effecting external actions.
