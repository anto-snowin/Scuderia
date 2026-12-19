import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";
import type { AgentStatus, TaskStatus, WorkflowStatus } from "@contracts";

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

export function formatRelativeTime(isoTimestamp?: string | null): string {
  if (!isoTimestamp) return "Never";
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) return "Unknown";
  const diffSeconds = Math.round((Date.now() - date.getTime()) / 1000);
  if (diffSeconds < 5) return "Just now";
  if (diffSeconds < 60) return `${diffSeconds}s ago`;
  const diffMinutes = Math.round(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes}m ago`;
  const diffHours = Math.round(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  return `${Math.round(diffHours / 24)}d ago`;
}

export function formatDuration(ms?: number | null): string {
  if (ms === null || ms === undefined || ms < 0) return "—";
  if (ms < 1000) return `${Math.round(ms)}ms`;
  const seconds = ms / 1000;
  if (seconds < 60) return `${seconds.toFixed(1)}s`;
  const mins = Math.floor(seconds / 60);
  const rem = Math.round(seconds % 60);
  return `${mins}m ${rem}s`;
}

export type StatusTone = "active" | "success" | "warning" | "danger" | "neutral" | "info";

export function getTaskStatusTone(status: TaskStatus): StatusTone {
  switch (status) {
    case "RUNNING":
      return "active";
    case "VERIFIED":
    case "COMPLETED":
      return "success";
    case "FAILED":
      return "danger";
    case "RETRYING":
    case "BLOCKED":
      return "warning";
    case "READY":
    case "ASSIGNED":
      return "info";
    case "CREATED":
    case "CANCELLED":
    default:
      return "neutral";
  }
}

export function getWorkflowStatusTone(status: WorkflowStatus): StatusTone {
  switch (status) {
    case "RUNNING":
      return "active";
    case "COMPLETED":
      return "success";
    case "FAILED":
      return "danger";
    case "WAITING_FOR_APPROVAL":
    case "PAUSED":
      return "warning";
    case "READY":
    case "PLANNING":
      return "info";
    case "CREATED":
    case "CANCELLED":
    default:
      return "neutral";
  }
}

export function getAgentStatusTone(status: AgentStatus): StatusTone {
  switch (status) {
    case "running":
      return "active";
    case "available":
      return "success";
    case "busy":
    case "waiting":
      return "warning";
    case "failed":
      return "danger";
    case "offline":
    default:
      return "neutral";
  }
}
