# Scuderia Architecture Contracts

All Scuderia layers communicate through eleven canonical contracts defined under `contracts/`.

## Contract Inventory

| Contract | JSON Schema | TypeScript (`contracts/typescript/`) | Python (`scuderia_contracts`) |
| :--- | :--- | :--- | :--- |
| Workflow | `workflow.schema.json` | `workflows.ts` (`Workflow`) | `workflows.py` (`Workflow`) |
| Task | `task.schema.json` | `workflows.ts` (`Task`) | `workflows.py` (`Task`) |
| Task Dependency | `task-dependency.schema.json` | `workflows.ts` (`TaskDependency`) | `workflows.py` (`TaskDependency`) |
| Agent Profile | `agent-profile.schema.json` | `agents.ts` (`AgentProfile`) | `agents.py` (`AgentProfile`) |
| Agent Capability | `agent-capability.schema.json` | `agents.ts` (`AgentCapability`) | `agents.py` (`AgentCapability`) |
| Agent Execution | `agent-execution.schema.json` | `execution.ts` (`AgentExecutionInterface`) | `execution.py` (`AgentExecutionInterface`) |
| Agent Message | `agent-message.schema.json` | `sync.ts` (`AgentMessage`) | `sync.py` (`AgentMessage`) |
| Event | `event.schema.json` | `sync.ts` (`ScuderiaEvent`) | `sync.py` (`ScuderiaEvent`) |
| Artifact | `artifact.schema.json` | `sync.ts` (`Artifact`) | `sync.py` (`Artifact`) |
| Runtime Adapter | `runtime-adapter.schema.json` | `execution.ts` (`RuntimeAdapterContract`) | `execution.py` (`RuntimeAdapterContract`) |
| Host Execution Adapter | `host-adapter.schema.json` | `execution.ts` (`HostExecutionAdapterContract`) | `execution.py` (`HostExecutionAdapterContract`) |

## Ensuring Skill & Runtime Compatibility

- The Scuderia Agent Skill (`skills/scuderia/`) generates workflow plans and task graphs conforming directly to `workflow.schema.json`, `task.schema.json`, and `task-dependency.schema.json`.
- When running in `host` mode, tasks execute via `HostExecutionAdapterContract`; when running in `runtime` or `hybrid` mode, the exact same JSON plan is ingested and validated by the FastAPI backend (`jsonschema` + `scuderia_contracts`).
- Run `python scripts/validate_contracts.py` (or `scripts/check.ps1`) after any contract update to verify Draft 2020-12 schema validity and enum synchronization.
