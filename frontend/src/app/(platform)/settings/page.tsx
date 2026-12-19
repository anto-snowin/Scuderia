"use client";

import { useState, type FormEvent } from "react";
import { LogOut, RefreshCw, Server, ShieldCheck } from "lucide-react";
import { EXECUTION_MODES, type ExecutionMode } from "@contracts";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Panel } from "@/components/ui/Panel";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { StatusIndicator } from "@/components/ui/StatusIndicator";
import { getStoredAuthToken, scuderiaApi, setStoredAuthToken } from "@/lib/api/client";
import { clientConfig, getApiPrefix } from "@/lib/config";
import { useRuntime } from "@/lib/execution/mode";
import { cn } from "@/lib/utils";

const MODE_META: Record<ExecutionMode, { title: string; description: string }> = {
  host: {
    title: "Host Execution",
    description: "Run via your AI host's subagents and tools only. Zero backend requests.",
  },
  hybrid: {
    title: "Hybrid Execution (Recommended)",
    description: "Connect to the backend runtime when available; fall back gracefully to Host mode.",
  },
  runtime: {
    title: "Runtime Execution",
    description: "Require the FastAPI runtime for persistence, external agents, and SSE streaming.",
  },
};

export default function SettingsPage() {
  const { executionMode, setExecutionMode, effectiveMode, health, checking, refreshHealth } =
    useRuntime();

  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [signedIn, setSignedIn] = useState<boolean>(() => Boolean(getStoredAuthToken()));
  const [authStatus, setAuthStatus] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  async function handleAuth(e: FormEvent) {
    e.preventDefault();
    setAuthError(null);
    setAuthStatus(null);
    try {
      const res =
        authMode === "register"
          ? await scuderiaApi.registerUser({
              email: email.trim(),
              display_name: displayName.trim(),
              password,
            })
          : await scuderiaApi.login({ email: email.trim(), password });
      setStoredAuthToken(res.access_token);
      setPassword("");
      setSignedIn(true);
      setAuthStatus(`Authenticated as ${res.email} (${res.role}).`);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Authentication failed");
    }
  }

  function handleSignOut() {
    setStoredAuthToken(null);
    setSignedIn(false);
    setAuthStatus("Session token cleared.");
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <SectionHeader
        eyebrow="Configuration"
        title="Settings"
        description="Manage hybrid execution policy, runtime connectivity, operator authentication, and security boundaries."
      />

      <Panel className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Server className="h-4 w-4 text-[#e10600]" />
            <h2 className="font-[family-name:var(--font-display)] text-base font-medium text-[#f5f3ef]">
              Runtime Connection
            </h2>
          </div>
          <Button
            size="sm"
            variant="secondary"
            disabled={checking}
            onClick={() => void refreshHealth()}
          >
            <RefreshCw className={cn("h-3.5 w-3.5", checking && "animate-spin")} />
            Check Health
          </Button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-sm border border-white/8 bg-[#070708]/75 p-3.5">
            <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#727a88]">
              Configured Endpoint
            </div>
            <div className="mt-1 font-mono text-xs text-[#f5f3ef] break-all">
              {getApiPrefix()}
            </div>
          </div>
          <div className="rounded-sm border border-white/8 bg-[#070708]/75 p-3.5 flex items-center justify-between">
            <div>
              <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#727a88]">
                Connection Status
              </div>
              <div className="mt-1">
                <StatusIndicator
                  tone={health.reachable ? "success" : "warning"}
                  label={health.reachable ? `${health.status} (v${health.version})` : "Unreachable"}
                  pulse={health.reachable}
                />
              </div>
            </div>
            <Badge tone="neutral">Active: {effectiveMode}</Badge>
          </div>
        </div>
        <p className="text-xs text-[#727a88]">
          Update <code className="font-mono text-[#adb5c2]">NEXT_PUBLIC_API_BASE_URL</code> in{" "}
          <code className="font-mono text-[#adb5c2]">frontend/.env.local</code> to point at another
          Scuderia runtime host.
        </p>
      </Panel>

      <Panel className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-[family-name:var(--font-display)] text-base font-medium text-[#f5f3ef]">
            Runtime Authentication
          </h2>
          <Badge tone={signedIn ? "success" : "neutral"}>
            {signedIn ? "Bearer Token Active" : "Unauthenticated"}
          </Badge>
        </div>

        {authError && (
          <div className="rounded-sm border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
            {authError}
          </div>
        )}
        {authStatus && (
          <div className="rounded-sm border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
            {authStatus}
          </div>
        )}

        {signedIn ? (
          <div className="flex items-center justify-between gap-4 rounded-sm border border-white/8 bg-[#070708]/75 p-4">
            <p className="text-xs text-[#adb5c2]">
              Protected runtime requests attach your session Bearer token automatically.
            </p>
            <Button variant="secondary" size="sm" onClick={handleSignOut}>
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </Button>
          </div>
        ) : (
          <form onSubmit={(e) => void handleAuth(e)} className="space-y-3">
            <div className="flex gap-2">
              <Button
                size="sm"
                variant={authMode === "login" ? "primary" : "ghost"}
                onClick={() => setAuthMode("login")}
              >
                Sign In
              </Button>
              <Button
                size="sm"
                variant={authMode === "register" ? "primary" : "ghost"}
                onClick={() => setAuthMode("register")}
              >
                Create Operator Account
              </Button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="operator@scuderia.local"
                className="rounded-sm border border-white/12 bg-[#070708] px-3 py-2 text-sm text-[#f5f3ef]"
              />
              {authMode === "register" && (
                <input
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Display Name"
                  className="rounded-sm border border-white/12 bg-[#070708] px-3 py-2 text-sm text-[#f5f3ef]"
                />
              )}
              <input
                type="password"
                required
                minLength={authMode === "register" ? 8 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password"
                className="rounded-sm border border-white/12 bg-[#070708] px-3 py-2 text-sm text-[#f5f3ef]"
              />
            </div>
            <Button type="submit" variant="primary" size="sm" disabled={!health.reachable}>
              {authMode === "register" ? "Register & Sign In" : "Authenticate"}
            </Button>
          </form>
        )}
      </Panel>

      <Panel className="space-y-4">
        <h2 className="font-[family-name:var(--font-display)] text-base font-medium text-[#f5f3ef]">
          Default Execution Mode
        </h2>
        <div className="grid gap-3 md:grid-cols-3">
          {EXECUTION_MODES.map((mode) => {
            const active = executionMode === mode;
            const meta = MODE_META[mode];
            return (
              <button
                key={mode}
                type="button"
                onClick={() => setExecutionMode(mode)}
                className={cn(
                  "rounded-sm border p-4 text-left transition-colors cursor-pointer",
                  active
                    ? "border-[#e10600] bg-[#e10600]/[0.08]"
                    : "border-white/10 bg-[#070708]/60 hover:border-white/25",
                )}
              >
                <span className="text-sm font-medium text-[#f5f3ef]">{meta.title}</span>
                <p className="mt-2 text-xs leading-relaxed text-[#adb5c2]">{meta.description}</p>
              </button>
            );
          })}
        </div>
      </Panel>

      <Panel className="space-y-3">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="h-4 w-4 text-emerald-400" />
          <h2 className="font-[family-name:var(--font-display)] text-base font-medium text-[#f5f3ef]">
            Security Posture
          </h2>
        </div>
        <p className="text-xs leading-relaxed text-[#adb5c2]">
          No API keys, database credentials, or encryption secrets are stored in browser bundles.
          External agent authentication uses server-side secret references inside the backend
          runtime.
        </p>
        <div className="font-mono text-[11px] text-[#727a88]">
          Demo Data Flag: {clientConfig.enableDemoData ? "enabled" : "disabled"} · Heartbeat:{" "}
          {clientConfig.runtimeHeartbeatMs}ms
        </div>
      </Panel>
    </div>
  );
}
