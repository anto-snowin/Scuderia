"""Validate canonical JSON Schemas and verify Python contract alignment."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from jsonschema import Draft202012Validator

from scuderia_contracts import (
    AgentMessageType,
    AgentProtocol,
    AgentStatus,
    AgentType,
    ArtifactType,
    AuthScheme,
    CapabilityCategory,
    DependencyCondition,
    DependencyType,
    EventSeverity,
    EventSource,
    EventType,
    ExecutionMode,
    HostPlatformKind,
    Modality,
    Priority,
    TaskStatus,
    WorkflowStatus,
    WorkspaceMode,
)

REPO_ROOT = Path(__file__).resolve().parent.parent
SCHEMAS_DIR = REPO_ROOT / "contracts" / "schemas"


def _load_schema(filename: str) -> dict[str, Any]:
    path = SCHEMAS_DIR / filename
    data: dict[str, Any] = json.loads(path.read_text(encoding="utf-8"))
    Draft202012Validator.check_schema(data)
    return data


def main() -> None:
    schema_files = sorted(SCHEMAS_DIR.glob("*.schema.json"))
    if len(schema_files) < 11:
        raise RuntimeError(f"Expected at least 11 contract schemas, found {len(schema_files)}")

    loaded: dict[str, dict[str, Any]] = {
        path.name: _load_schema(path.name) for path in schema_files
    }

    checks: list[tuple[str, list[str], list[str]]] = [
        (
            "workflow.status",
            loaded["workflow.schema.json"]["properties"]["status"]["enum"],
            [item.value for item in WorkflowStatus],
        ),
        (
            "workflow.execution_mode",
            loaded["workflow.schema.json"]["properties"]["execution_mode"]["enum"],
            [item.value for item in ExecutionMode],
        ),
        (
            "workflow.priority",
            loaded["workflow.schema.json"]["properties"]["priority"]["enum"],
            [item.value for item in Priority],
        ),
        (
            "task.status",
            loaded["task.schema.json"]["properties"]["status"]["enum"],
            [item.value for item in TaskStatus],
        ),
        (
            "task_dependency.dependency_type",
            loaded["task-dependency.schema.json"]["properties"]["dependency_type"]["enum"],
            [item.value for item in DependencyType],
        ),
        (
            "task_dependency.condition",
            loaded["task-dependency.schema.json"]["properties"]["condition"]["enum"],
            [item.value for item in DependencyCondition],
        ),
        (
            "agent.agent_type",
            loaded["agent-profile.schema.json"]["properties"]["agent_type"]["enum"],
            [item.value for item in AgentType],
        ),
        (
            "agent.protocol",
            loaded["agent-profile.schema.json"]["properties"]["protocol"]["enum"],
            [item.value for item in AgentProtocol],
        ),
        (
            "agent.status",
            loaded["agent-profile.schema.json"]["properties"]["status"]["enum"],
            [item.value for item in AgentStatus],
        ),
        (
            "agent.auth_scheme",
            loaded["agent-profile.schema.json"]["properties"]["auth_scheme"]["enum"],
            [item.value for item in AuthScheme],
        ),
        (
            "capability.category",
            loaded["agent-capability.schema.json"]["properties"]["category"]["enum"],
            [item.value for item in CapabilityCategory],
        ),
        (
            "capability.input_modalities",
            loaded["agent-capability.schema.json"]["properties"]["input_modalities"]["items"]["enum"],
            [item.value for item in Modality],
        ),
        (
            "artifact.artifact_type",
            loaded["artifact.schema.json"]["properties"]["artifact_type"]["enum"],
            [item.value for item in ArtifactType],
        ),
        (
            "message.message_type",
            loaded["agent-message.schema.json"]["properties"]["message_type"]["enum"],
            [item.value for item in AgentMessageType],
        ),
        (
            "event.event_type",
            loaded["event.schema.json"]["properties"]["event_type"]["enum"],
            [item.value for item in EventType],
        ),
        (
            "event.severity",
            loaded["event.schema.json"]["properties"]["severity"]["enum"],
            [item.value for item in EventSeverity],
        ),
        (
            "event.source",
            loaded["event.schema.json"]["properties"]["source"]["enum"],
            [item.value for item in EventSource],
        ),
        (
            "host.platform",
            loaded["host-adapter.schema.json"]["$defs"]["HostCapabilities"]["properties"]["platform"]["enum"],
            [item.value for item in HostPlatformKind],
        ),
        (
            "host.workspace_mode",
            loaded["host-adapter.schema.json"]["$defs"]["HostDelegationRequest"]["properties"]["workspace_mode"]["enum"],
            [item.value for item in WorkspaceMode],
        ),
    ]

    for label, schema_values, enum_values in checks:
        if schema_values != enum_values:
            raise AssertionError(
                f"Contract mismatch for {label}: schema={schema_values} != python={enum_values}"
            )

    print(f"Validated {len(loaded)} JSON Schemas and {len(checks)} enum alignments successfully.")


if __name__ == "__main__":
    main()
