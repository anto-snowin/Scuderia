import type { ExecutionMode } from "@contracts";

const VALID_MODES = new Set<ExecutionMode>(["host", "runtime", "hybrid"]);

function parseExecutionMode(raw: string | undefined): ExecutionMode {
  if (raw && VALID_MODES.has(raw as ExecutionMode)) {
    return raw as ExecutionMode;
  }
  return "hybrid";
}

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  const parsed = Number.parseInt(raw ?? "", 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export const clientConfig = {
  appName: process.env.NEXT_PUBLIC_APP_NAME ?? "Scuderia",
  apiBaseUrl: (process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://127.0.0.1:8000").replace(
    /\/+$/,
    "",
  ),
  apiVersion: process.env.NEXT_PUBLIC_API_VERSION ?? "v1",
  defaultExecutionMode: parseExecutionMode(process.env.NEXT_PUBLIC_DEFAULT_EXECUTION_MODE),
  runtimeHeartbeatMs: parsePositiveInt(process.env.NEXT_PUBLIC_RUNTIME_HEARTBEAT_MS, 15000),
  enableDemoData: process.env.NEXT_PUBLIC_ENABLE_DEMO_DATA === "true",
  enable3DTelemetry: process.env.NEXT_PUBLIC_ENABLE_3D_TELEMETRY === "true",
} as const;

export function getApiPrefix(): string {
  return `${clientConfig.apiBaseUrl}/api/${clientConfig.apiVersion}`;
}
