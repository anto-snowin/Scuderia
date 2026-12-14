import type { AgentProfile } from "./agents";
import type { API_VERSION, CONTRACT_SCHEMA_VERSION, ContractError } from "./common";
import type { AgentMessage, Artifact, ScuderiaEvent } from "./sync";
import type { Workflow } from "./workflows";

export const AGENT_EXECUTION_STATUSES = [
  "completed",
  "failed",
  "waiting_for_approval",
  "cancelled",
] as const;
export type AgentExecutionStatus = (typeof AGENT_EXECUTION_STATUSES)[number];

export interface ExecutionMetrics {
  duration_ms?: number;
  token_usage?: number | null;
  cost_usd?: number | null;
}

export interface AgentExecutionRequest {
  schema_version: typeof CONTRACT_SCHEMA_VERSION;
  execution_id: string;
  workflow_id: string;
  task_id: string;
  attempt_number: number;
  agent_id: string;
  task_key: string;
  objective: string;
  instructions: string;
  required_capabilities: string[];
  input_payload: Record<string, unknown>;
  context_snapshot: Record<string, unknown>;
  input_artifacts: Artifact[];
  idempotency_key: string;
  timeout_seconds: number;
  callback_url?: string | null;
  trace_id?: string | null;
}

export interface AgentExecutionResult {
  schema_version: typeof CONTRACT_SCHEMA_VERSION;
  execution_id: string;
  workflow_id: string;
  task_id: string;
  attempt_number: number;
  agent_id: string;
  status: AgentExecutionStatus;
  summary: string;
  output_payload: Record<string, unknown>;
  produced_artifacts: Artifact[];
  emitted_messages: AgentMessage[];
  error?: ContractError | null;
  metrics?: ExecutionMetrics;
  completed_at: string;
}

export interface AgentExecutionInterface {
  execute(request: AgentExecutionRequest, signal?: AbortSignal): Promise<AgentExecutionResult>;
  cancel(executionId: string): Promise<boolean>;
  healthCheck(agent: AgentProfile): Promise<boolean>;
}

export interface RuntimeCapabilities {
  schema_version: typeof CONTRACT_SCHEMA_VERSION;
  api_version: typeof API_VERSION;
  supports_persistence: boolean;
  supports_sse: boolean;
  supports_external_agents: boolean;
  supports_a2a: boolean;
  supports_mcp: boolean;
  supports_recovery: boolean;
}

export interface RuntimeHealthStatus {
  schema_version: typeof CONTRACT_SCHEMA_VERSION;
  reachable: boolean;
  status: "healthy" | "degraded" | "unavailable";
  version: string;
  active_workflows: number;
  registered_agents: number;
  checked_at: string;
}

export interface RuntimeAdapterContract {
  detectHealth(): Promise<RuntimeHealthStatus>;
  getCapabilities(): Promise<RuntimeCapabilities>;
  createWorkflow(workflow: Workflow): Promise<Workflow>;
  getWorkflow(workflowId: string): Promise<Workflow>;
  listWorkflows(): Promise<Workflow[]>;
  startWorkflow(workflowId: string): Promise<Workflow>;
  pauseWorkflow(workflowId: string): Promise<Workflow>;
  resumeWorkflow(workflowId: string): Promise<Workflow>;
  cancelWorkflow(workflowId: string): Promise<Workflow>;
  registerAgent(agent: AgentProfile): Promise<AgentProfile>;
  listAgents(): Promise<AgentProfile[]>;
  publishMessage(message: AgentMessage): Promise<AgentMessage>;
  subscribeEvents(
    workflowId: string,
    onEvent: (event: ScuderiaEvent) => void,
    afterSequence?: number,
  ): () => void;
}

export const HOST_PLATFORM_KINDS = [
  "antigravity",
  "claude_code",
  "codex",
  "gemini_cli",
  "generic_host",
  "browser_local",
] as const;
export type HostPlatformKind = (typeof HOST_PLATFORM_KINDS)[number];

export const WORKSPACE_MODES = ["inherit", "branch", "share"] as const;
export type WorkspaceMode = (typeof WORKSPACE_MODES)[number];

export interface HostCapabilities {
  schema_version: typeof CONTRACT_SCHEMA_VERSION;
  platform: HostPlatformKind;
  supports_subagents: boolean;
  supports_parallel_delegation: boolean;
  supports_background_tasks: boolean;
  supports_mcp_tools: boolean;
  supports_workspace_isolation: boolean;
  max_concurrent_subagents: number;
}

export interface HostDelegationRequest {
  schema_version: typeof CONTRACT_SCHEMA_VERSION;
  workflow_id: string;
  task_id: string;
  task_key: string;
  role_title: string;
  objective: string;
  instructions: string;
  required_capabilities: string[];
  context_summary?: string;
  input_artifacts?: Artifact[];
  allowed_tools?: string[];
  workspace_mode: WorkspaceMode;
  requires_approval: boolean;
}

export interface HostDelegationResult {
  schema_version: typeof CONTRACT_SCHEMA_VERSION;
  workflow_id: string;
  task_id: string;
  host_delegation_id: string;
  status: AgentExecutionStatus;
  output_summary: string;
  output_payload: Record<string, unknown>;
  produced_artifacts: Artifact[];
  error?: Omit<ContractError, "details"> | null;
}

export interface HostExecutionAdapterContract {
  probeCapabilities(): Promise<HostCapabilities>;
  delegateTask(request: HostDelegationRequest): Promise<HostDelegationResult>;
  cancelDelegation(hostDelegationId: string): Promise<boolean>;
  syncToRuntime?(workflowId: string, event: ScuderiaEvent): Promise<void>;
}
