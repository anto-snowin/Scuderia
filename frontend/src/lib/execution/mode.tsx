"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import type { ExecutionMode, RuntimeHealthStatus } from "@contracts";
import { CONTRACT_SCHEMA_VERSION } from "@contracts";
import { scuderiaApi } from "@/lib/api/client";
import { clientConfig } from "@/lib/config";

export interface RuntimeContextValue {
  executionMode: ExecutionMode;
  setExecutionMode: (mode: ExecutionMode) => void;
  effectiveMode: "host" | "runtime";
  health: RuntimeHealthStatus;
  checking: boolean;
  refreshHealth: () => Promise<void>;
}

const STORAGE_KEY = "scuderia.execution_mode";
const modeListeners = new Set<() => void>();

function subscribeMode(callback: () => void): () => void {
  modeListeners.add(callback);
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) callback();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    modeListeners.delete(callback);
    window.removeEventListener("storage", onStorage);
  };
}

function getModeSnapshot(): ExecutionMode {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === "host" || saved === "runtime" || saved === "hybrid") {
      return saved;
    }
  } catch {
    // Ignore storage errors
  }
  return clientConfig.defaultExecutionMode;
}

function getServerModeSnapshot(): ExecutionMode {
  return clientConfig.defaultExecutionMode;
}

const INITIAL_HEALTH: RuntimeHealthStatus = {
  schema_version: CONTRACT_SCHEMA_VERSION,
  reachable: false,
  status: "unavailable",
  version: "unknown",
  active_workflows: 0,
  registered_agents: 0,
  checked_at: "",
};

const RuntimeContext = createContext<RuntimeContextValue | null>(null);

export function RuntimeProvider({ children }: { children: ReactNode }) {
  const executionMode = useSyncExternalStore(
    subscribeMode,
    getModeSnapshot,
    getServerModeSnapshot,
  );
  const [health, setHealth] = useState<RuntimeHealthStatus>(INITIAL_HEALTH);
  const [checking, setChecking] = useState(false);

  const setExecutionMode = useCallback((mode: ExecutionMode) => {
    try {
      window.localStorage.setItem(STORAGE_KEY, mode);
    } catch {
      // Ignore storage errors
    }
    modeListeners.forEach((listener) => listener());
  }, []);

  const refreshHealth = useCallback(async () => {
    if (executionMode === "host") {
      setHealth({
        ...INITIAL_HEALTH,
        checked_at: new Date().toISOString(),
      });
      return;
    }
    setChecking(true);
    try {
      const next = await scuderiaApi.checkHealth();
      setHealth(next);
    } finally {
      setChecking(false);
    }
  }, [executionMode]);

  useEffect(() => {
    if (executionMode === "host") return;
    let active = true;
    const poll = async () => {
      const next = await scuderiaApi.checkHealth();
      if (active) setHealth(next);
    };
    void poll();
    const interval = window.setInterval(() => {
      void poll();
    }, clientConfig.runtimeHeartbeatMs);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [executionMode]);

  const effectiveHealth =
    executionMode === "host" ? INITIAL_HEALTH : health;

  const effectiveMode: "host" | "runtime" =
    executionMode === "runtime"
      ? effectiveHealth.reachable
        ? "runtime"
        : "host"
      : executionMode === "hybrid" && effectiveHealth.reachable
        ? "runtime"
        : "host";

  const value = useMemo(
    () => ({
      executionMode,
      setExecutionMode,
      effectiveMode,
      health: effectiveHealth,
      checking,
      refreshHealth,
    }),
    [executionMode, setExecutionMode, effectiveMode, effectiveHealth, checking, refreshHealth],
  );

  return <RuntimeContext.Provider value={value}>{children}</RuntimeContext.Provider>;
}

export function useRuntime(): RuntimeContextValue {
  const ctx = useContext(RuntimeContext);
  if (!ctx) {
    throw new Error("useRuntime must be used inside RuntimeProvider");
  }
  return ctx;
}
