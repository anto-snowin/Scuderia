import type { CONTRACT_SCHEMA_VERSION, ContractError, ExecutionMode, Priority } from "./common";

export const WORKFLOW_STATUSES = [
  "CREATED",
  "PLANNING",
  "READY",
  "RUNNING",
  "PAUSED",
  "WAITING_FOR_APPROVAL",
  "COMPLETED",
  "FAILED",
  "CANCELLED",
] as const;
export type WorkflowStatus = (typeof WORKFLOW_STATUSES)[number];

export const TASK_STATUSES = [
  "CREATED",
  "BLOCKED",
  "READY",
  "ASSIGNED",
  "RUNNING",
  "COMPLETED",
  "FAILED",
  "RETRYING",
  "CANCELLED",
  "VERIFIED",
] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const DEPENDENCY_TYPES = [
  "finish_to_start",
  "artifact_barrier",
  "approval_gate",
] as const;
export type DependencyType = (typeof DEPENDENCY_TYPES)[number];

export const DEPENDENCY_CONDITIONS = ["all_succeeded", "verified_only"] as const;
export type DependencyCondition = (typeof DEPENDENCY_CONDITIONS)[number];

export interface RetryPolicy {
  max_retries: number;
  backoff_seconds: number;
  allow_retry_side_effects: boolean;
}

export interface TaskDependency {
  schema_version: typeof CONTRACT_SCHEMA_VERSION;
  id: string;
  workflow_id: string;
  task_id: string;
  depends_on_task_id: string;
  dependency_type: DependencyType;
  required_artifact_keys?: string[];
  condition: DependencyCondition;
  created_at?: string | null;
}

export interface Task {
  schema_version: typeof CONTRACT_SCHEMA_VERSION;
  id: string;
  workflow_id: string;
  key: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: Priority;
  required_capabilities: string[];
  preferred_agent_id?: string | null;
  assigned_agent_id?: string | null;
  execution_mode: ExecutionMode;
  input_payload?: Record<string, unknown>;
  expected_outputs?: string[];
  output_payload?: Record<string, unknown> | null;
  side_effecting: boolean;
  idempotency_key?: string | null;
  requires_approval: boolean;
  retry_policy: RetryPolicy;
  timeout_seconds: number;
  attempt_count: number;
  error?: Omit<ContractError, "details"> | null;
  created_at?: string | null;
  updated_at?: string | null;
  started_at?: string | null;
  completed_at?: string | null;
}

export interface Workflow {
  schema_version: typeof CONTRACT_SCHEMA_VERSION;
  id: string;
  title: string;
  objective: string;
  requirements: string[];
  execution_mode: ExecutionMode;
  status: WorkflowStatus;
  priority: Priority;
  tasks: Task[];
  dependencies: TaskDependency[];
  assigned_agent_ids?: string[];
  context_snapshot_id?: string | null;
  max_parallel_tasks: number;
  created_by?: string | null;
  final_output?: Record<string, unknown> | null;
  error_summary?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
  started_at?: string | null;
  completed_at?: string | null;
}
