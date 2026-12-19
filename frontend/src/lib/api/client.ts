import type {
  AgentMessage,
  AgentProfile,
  RuntimeHealthStatus,
  ScuderiaEvent,
  Task,
  Workflow,
} from "@contracts";
import { CONTRACT_SCHEMA_VERSION } from "@contracts";
import { getApiPrefix } from "@/lib/config";

export interface ApiErrorEnvelope {
  error: {
    code: string;
    message: string;
    retryable: boolean;
    trace_id?: string | null;
    details?: Record<string, unknown>;
  };
}

export class ScuderiaApiError extends Error {
  public readonly code: string;
  public readonly status: number;
  public readonly retryable: boolean;
  public readonly traceId?: string | null;

  constructor(
    message: string,
    opts: { code: string; status: number; retryable?: boolean; traceId?: string | null },
  ) {
    super(message);
    this.name = "ScuderiaApiError";
    this.code = opts.code;
    this.status = opts.status;
    this.retryable = opts.retryable ?? false;
    this.traceId = opts.traceId;
  }
}

export interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
  timeoutMs?: number;
  token?: string;
  idempotencyKey?: string;
  signal?: AbortSignal;
}

const AUTH_TOKEN_KEY = "scuderia.access_token";

export function getStoredAuthToken(): string | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    return window.localStorage.getItem(AUTH_TOKEN_KEY) ?? undefined;
  } catch {
    return undefined;
  }
}

export function setStoredAuthToken(token: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (token) {
      window.localStorage.setItem(AUTH_TOKEN_KEY, token);
    } else {
      window.localStorage.removeItem(AUTH_TOKEN_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

async function requestJson<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const controller = new AbortController();
  const timeoutMs = options.timeoutMs ?? 8000;
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const signal = options.signal
    ? AbortSignal.any([controller.signal, options.signal])
    : controller.signal;

  const headers: Record<string, string> = {
    Accept: "application/json",
  };
  if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
  }
  const resolvedToken = options.token ?? getStoredAuthToken();
  if (resolvedToken) {
    headers.Authorization = `Bearer ${resolvedToken}`;
  }
  if (options.idempotencyKey) {
    headers["Idempotency-Key"] = options.idempotencyKey;
  }

  try {
    const response = await fetch(`${getApiPrefix()}${path}`, {
      method: options.method ?? "GET",
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal,
      cache: "no-store",
    });

    if (!response.ok) {
      let envelope: ApiErrorEnvelope | null = null;
      try {
        envelope = (await response.json()) as ApiErrorEnvelope;
      } catch {
        // Response body is not JSON
      }
      throw new ScuderiaApiError(
        envelope?.error?.message ?? `Runtime request failed with HTTP ${response.status}`,
        {
          code: envelope?.error?.code ?? `HTTP_${response.status}`,
          status: response.status,
          retryable: envelope?.error?.retryable ?? response.status >= 500,
          traceId: envelope?.error?.trace_id,
        },
      );
    }

    if (response.status === 204) {
      return undefined as T;
    }

    return (await response.json()) as T;
  } catch (err) {
    if (err instanceof ScuderiaApiError) throw err;
    throw new ScuderiaApiError(
      err instanceof Error ? err.message : "Unable to reach Scuderia runtime",
      {
        code: "RUNTIME_UNREACHABLE",
        status: 0,
        retryable: true,
      },
    );
  } finally {
    clearTimeout(timer);
  }
}

export interface AuthTokenResponse {
  access_token: string;
  token_type: "bearer";
  user_id: string;
  email: string;
  role: string;
}

export const scuderiaApi = {
  registerUser(payload: {
    email: string;
    display_name: string;
    password: string;
  }): Promise<AuthTokenResponse> {
    return requestJson<AuthTokenResponse>("/auth/register", { method: "POST", body: payload });
  },

  login(payload: { email: string; password: string }): Promise<AuthTokenResponse> {
    return requestJson<AuthTokenResponse>("/auth/token", { method: "POST", body: payload });
  },

  async checkHealth(timeoutMs = 3500): Promise<RuntimeHealthStatus> {
    try {
      return await requestJson<RuntimeHealthStatus>("/health", { timeoutMs });
    } catch {
      return {
        schema_version: CONTRACT_SCHEMA_VERSION,
        reachable: false,
        status: "unavailable",
        version: "unknown",
        active_workflows: 0,
        registered_agents: 0,
        checked_at: new Date().toISOString(),
      };
    }
  },

  listWorkflows(token?: string): Promise<Workflow[]> {
    return requestJson<Workflow[]>("/workflows", { token });
  },

  getWorkflow(workflowId: string, token?: string): Promise<Workflow> {
    return requestJson<Workflow>(`/workflows/${encodeURIComponent(workflowId)}`, { token });
  },

  createWorkflow(payload: Record<string, unknown>, token?: string): Promise<Workflow> {
    return requestJson<Workflow>("/workflows", { method: "POST", body: payload, token });
  },

  executeWorkflow(workflowId: string, token?: string): Promise<Workflow> {
    return requestJson<Workflow>(`/workflows/${encodeURIComponent(workflowId)}/execute`, {
      method: "POST",
      token,
    });
  },

  pauseWorkflow(workflowId: string, token?: string): Promise<Workflow> {
    return requestJson<Workflow>(`/workflows/${encodeURIComponent(workflowId)}/pause`, {
      method: "POST",
      token,
    });
  },

  resumeWorkflow(workflowId: string, token?: string): Promise<Workflow> {
    return requestJson<Workflow>(`/workflows/${encodeURIComponent(workflowId)}/resume`, {
      method: "POST",
      token,
    });
  },

  cancelWorkflow(workflowId: string, token?: string): Promise<Workflow> {
    return requestJson<Workflow>(`/workflows/${encodeURIComponent(workflowId)}/cancel`, {
      method: "POST",
      token,
    });
  },

  listAgents(token?: string): Promise<AgentProfile[]> {
    return requestJson<AgentProfile[]>("/agents", { token });
  },

  registerAgent(payload: Record<string, unknown>, token?: string): Promise<AgentProfile> {
    return requestJson<AgentProfile>("/agents/register", { method: "POST", body: payload, token });
  },

  updateAgent(
    agentId: string,
    payload: Record<string, unknown>,
    token?: string,
  ): Promise<AgentProfile> {
    return requestJson<AgentProfile>(`/agents/${encodeURIComponent(agentId)}`, {
      method: "PATCH",
      body: payload,
      token,
    });
  },

  deleteAgent(agentId: string, token?: string): Promise<void> {
    return requestJson<void>(`/agents/${encodeURIComponent(agentId)}`, {
      method: "DELETE",
      token,
    });
  },

  listTasks(workflowId?: string, token?: string): Promise<Task[]> {
    const query = workflowId ? `?workflow_id=${encodeURIComponent(workflowId)}` : "";
    return requestJson<Task[]>(`/tasks${query}`, { token });
  },

  listWorkflowMessages(workflowId: string, token?: string): Promise<AgentMessage[]> {
    return requestJson<AgentMessage[]>(
      `/workflows/${encodeURIComponent(workflowId)}/messages`,
      { token },
    );
  },

  publishMessage(payload: Record<string, unknown>, token?: string): Promise<AgentMessage> {
    return requestJson<AgentMessage>("/messages", { method: "POST", body: payload, token });
  },

  listWorkflowEvents(workflowId: string, afterSequence = 0, token?: string): Promise<ScuderiaEvent[]> {
    return requestJson<ScuderiaEvent[]>(
      `/workflows/${encodeURIComponent(workflowId)}/events?after_sequence=${afterSequence}&stream=false`,
      { token },
    );
  },

  subscribeWorkflowEvents(
    workflowId: string,
    onEvent: (event: ScuderiaEvent) => void,
    options?: { afterSequence?: number; onError?: (err: Event) => void },
  ): () => void {
    const params = new URLSearchParams();
    params.set("stream", "true");
    if (options?.afterSequence && options.afterSequence > 0) {
      params.set("after_sequence", String(options.afterSequence));
    }
    const source = new EventSource(
      `${getApiPrefix()}/workflows/${encodeURIComponent(workflowId)}/events?${params.toString()}`,
    );

    const handleFrame = (msg: MessageEvent<string>) => {
      try {
        const parsed = JSON.parse(msg.data) as ScuderiaEvent;
        onEvent(parsed);
      } catch {
        // Ignore malformed heartbeat frames
      }
    };

    source.onmessage = handleFrame;
    source.addEventListener("scuderia", handleFrame as EventListener);
    source.onerror = (err) => options?.onError?.(err);

    return () => {
      source.close();
    };
  },
};
