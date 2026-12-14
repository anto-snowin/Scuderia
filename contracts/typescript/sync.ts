import type { CONTRACT_SCHEMA_VERSION } from "./common";

export const ARTIFACT_TYPES = [
  "document",
  "code",
  "diagram",
  "dataset",
  "plan",
  "report",
  "patch",
  "binary",
  "other",
] as const;
export type ArtifactType = (typeof ARTIFACT_TYPES)[number];

export interface Artifact {
  schema_version: typeof CONTRACT_SCHEMA_VERSION;
  id: string;
  workflow_id: string;
  task_id: string;
  produced_by_agent_id: string;
  key: string;
  name: string;
  artifact_type: ArtifactType;
  mime_type: string;
  version: number;
  checksum_sha256: string;
  size_bytes: number;
  storage_uri: string;
  inline_preview?: string | null;
  metadata?: Record<string, unknown>;
  created_at: string;
}

export const AGENT_MESSAGE_TYPES = [
  "task_handoff",
  "context_update",
  "artifact_share",
  "status_report",
  "clarification_request",
  "conflict_notice",
  "approval_request",
  "verification_result",
  "system_notice",
] as const;
export type AgentMessageType = (typeof AGENT_MESSAGE_TYPES)[number];

export interface AgentMessage {
  schema_version: typeof CONTRACT_SCHEMA_VERSION;
  id: string;
  workflow_id: string;
  task_id?: string | null;
  sender_agent_id: string;
  recipient_agent_id?: string | null;
  message_type: AgentMessageType;
  subject: string;
  content: string;
  payload?: Record<string, unknown>;
  artifact_refs?: string[];
  correlation_id?: string | null;
  reply_to_message_id?: string | null;
  timestamp: string;
}

export const EVENT_TYPES = [
  "workflow.created",
  "workflow.planned",
  "workflow.started",
  "workflow.paused",
  "workflow.resumed",
  "workflow.waiting_approval",
  "workflow.completed",
  "workflow.failed",
  "workflow.cancelled",
  "task.created",
  "task.blocked",
  "task.ready",
  "task.assigned",
  "task.started",
  "task.completed",
  "task.verified",
  "task.failed",
  "task.retrying",
  "task.cancelled",
  "agent.registered",
  "agent.updated",
  "agent.status_changed",
  "message.sent",
  "artifact.created",
  "context.updated",
  "barrier.satisfied",
  "conflict.detected",
  "conflict.resolved",
  "recovery.triggered",
  "approval.requested",
  "approval.decided",
] as const;
export type EventType = (typeof EVENT_TYPES)[number];

export const EVENT_SEVERITIES = ["debug", "info", "warning", "error", "critical"] as const;
export type EventSeverity = (typeof EVENT_SEVERITIES)[number];

export const EVENT_SOURCES = [
  "skill",
  "orchestrator",
  "scheduler",
  "sync_engine",
  "adapter",
  "recovery",
  "security",
  "user",
] as const;
export type EventSource = (typeof EVENT_SOURCES)[number];

export interface ScuderiaEvent {
  schema_version: typeof CONTRACT_SCHEMA_VERSION;
  id: string;
  sequence_number: number;
  workflow_id: string;
  task_id?: string | null;
  agent_id?: string | null;
  event_type: EventType;
  severity: EventSeverity;
  source: EventSource;
  payload: Record<string, unknown>;
  trace_id?: string | null;
  timestamp: string;
}
