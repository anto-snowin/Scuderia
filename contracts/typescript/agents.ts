import type { CONTRACT_SCHEMA_VERSION } from "./common";

export const AGENT_TYPES = ["host", "native", "external", "a2a", "mcp", "custom"] as const;
export type AgentType = (typeof AGENT_TYPES)[number];

export const AGENT_PROTOCOLS = [
  "host_subagent",
  "scuderia_native",
  "http_rest",
  "a2a_v1",
  "mcp_stdio",
  "mcp_sse",
  "custom",
] as const;
export type AgentProtocol = (typeof AGENT_PROTOCOLS)[number];

export const AGENT_STATUSES = [
  "available",
  "busy",
  "running",
  "waiting",
  "failed",
  "offline",
] as const;
export type AgentStatus = (typeof AGENT_STATUSES)[number];

export const AUTH_SCHEMES = [
  "none",
  "bearer_secret_ref",
  "hmac_secret_ref",
  "oauth2_ref",
  "host_managed",
] as const;
export type AuthScheme = (typeof AUTH_SCHEMES)[number];

export const CAPABILITY_CATEGORIES = [
  "research",
  "architecture",
  "planning",
  "coding",
  "review",
  "testing",
  "documentation",
  "orchestration",
  "tool_execution",
  "verification",
  "custom",
] as const;
export type CapabilityCategory = (typeof CAPABILITY_CATEGORIES)[number];

export const MODALITIES = ["text", "json", "code", "artifact", "structured_plan"] as const;
export type Modality = (typeof MODALITIES)[number];

export interface AgentCapability {
  schema_version: typeof CONTRACT_SCHEMA_VERSION;
  id: string;
  name: string;
  category: CapabilityCategory;
  description: string;
  input_modalities: Modality[];
  output_modalities: Modality[];
  tools_supported?: string[];
  supports_parallel: boolean;
  supports_streaming: boolean;
  requires_human_approval: boolean;
  confidence_score?: number;
}

export interface AgentProfile {
  schema_version: typeof CONTRACT_SCHEMA_VERSION;
  id: string;
  name: string;
  description: string;
  agent_type: AgentType;
  protocol: AgentProtocol;
  endpoint?: string | null;
  auth_scheme: AuthScheme;
  /** Reference alias to a server-side secret; never a raw credential or token. */
  credential_ref?: string | null;
  capabilities: AgentCapability[];
  status: AgentStatus;
  enabled: boolean;
  max_concurrency: number;
  timeout_seconds: number;
  metadata?: Record<string, unknown>;
  last_active_at?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
}
