export const CONTRACT_SCHEMA_VERSION = "1.0.0" as const;
export const API_VERSION = "v1" as const;

export const EXECUTION_MODES = ["host", "runtime", "hybrid"] as const;
export type ExecutionMode = (typeof EXECUTION_MODES)[number];

export const PRIORITIES = ["low", "normal", "high", "critical"] as const;
export type Priority = (typeof PRIORITIES)[number];

export interface ContractError {
  code: string;
  message: string;
  retryable: boolean;
  details?: Record<string, unknown>;
}
