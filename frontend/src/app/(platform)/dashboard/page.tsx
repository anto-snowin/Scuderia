"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  Activity,
  ArrowRight,
  Bot,
  CheckCircle2,
  GitBranch,
  Layers,
  XCircle,
} from "lucide-react";
import type { AgentProfile, Task, Workflow } from "@contracts";
import { RuntimeOfflineBanner } from "@/components/platform/RuntimeOfflineBanner";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { MetricTile } from "@/components/ui/MetricTile";
import { Panel } from "@/components/ui/Panel";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { StatusIndicator } from "@/components/ui/StatusIndicator";
import { scuderiaApi } from "@/lib/api/client";
import { useRuntime } from "@/lib/execution/mode";
import { formatRelativeTime, getWorkflowStatusTone } from "@/lib/utils";

export default function DashboardPage() {
  const { health } = useRuntime();
  const [workflows, setWorkflows] = useState<Workflow[]>([]);
  const [agents, setAgents] = useState<AgentProfile[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!health.reachable) return;
    let active = true;
    const load = async () => {
      try {
        const [wfList, agentList, taskList] = await Promise.all([
          scuderiaApi.listWorkflows(),
          scuderiaApi.listAgents(),
          scuderiaApi.listTasks(),
        ]);
        if (!active) return;
        setWorkflows(wfList);
        setAgents(agentList);
        setTasks(taskList);
        setError(null);
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Failed to load operations telemetry");
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [health.reachable]);

  const activeWorkflows = workflows.filter((w) => w.status === "RUNNING").length;
  const availableAgents = agents.filter((a) => a.enabled && a.status === "available").length;
  const completedTasks = tasks.filter(
    (t) => t.status === "COMPLETED" || t.status === "VERIFIED",
  ).length;
  const failedTasks = tasks.filter((t) => t.status === "FAILED").length;
  const finishedTotal = completedTasks + failedTasks;
  const successRate =
    finishedTotal > 0 ? `${Math.round((completedTasks / finishedTotal) * 100)}%` : "—";

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <SectionHeader
          eyebrow="Operations Command"
          title="Dashboard"
          description="Live status across coordinated workflows, registered agents, and DAG execution tasks."
        />
        <div className="flex items-center gap-3">
          <Link href="/agents">
            <Button variant="secondary" size="sm">
              Register Agent
            </Button>
          </Link>
          <Link href="/workflows">
            <Button variant="primary" size="sm">
              New Workflow
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </Link>
        </div>
      </div>

      <RuntimeOfflineBanner />

      {error && (
        <Panel className="border-red-500/30 bg-red-500/[0.06] text-sm text-red-300">{error}</Panel>
      )}

      {/* Primary KPI Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricTile
          label="Total Workflows"
          value={loading ? "…" : workflows.length}
          hint={`${activeWorkflows} actively running`}
          accent
          icon={<GitBranch className="h-4 w-4" />}
        />
        <MetricTile
          label="Registered Agents"
          value={loading ? "…" : agents.length}
          hint={`${availableAgents} currently available`}
          icon={<Bot className="h-4 w-4" />}
        />
        <MetricTile
          label="Tasks Completed"
          value={loading ? "…" : completedTasks}
          hint={`${failedTasks} failed across ${tasks.length} total`}
          icon={<CheckCircle2 className="h-4 w-4" />}
        />
        <MetricTile
          label="Success Rate"
          value={loading ? "…" : successRate}
          hint={finishedTotal > 0 ? `${finishedTotal} terminal tasks` : "No terminal tasks yet"}
          icon={<Activity className="h-4 w-4" />}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Workflows list */}
        <div className="lg:col-span-8 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-[family-name:var(--font-display)] text-lg font-medium text-[#f5f3ef]">
              Recent Workflows
            </h2>
            <Link
              href="/live"
              className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#adb5c2] hover:text-[#e10600] transition-colors"
            >
              Open Live Center →
            </Link>
          </div>

          {workflows.length === 0 ? (
            <EmptyState
              icon={<Layers className="h-5 w-5" />}
              title={health.reachable ? "No workflows created yet" : "Awaiting runtime connection"}
              description={
                health.reachable
                  ? "Create your first objective in the Workflow Builder to generate a validated multi-agent DAG."
                  : "Start the Scuderia FastAPI runtime to persist workflows and track real execution history."
              }
              action={
                <Link href="/workflows">
                  <Button variant="primary" size="sm">
                    Open Workflow Builder
                  </Button>
                </Link>
              }
            />
          ) : (
            <div className="space-y-3">
              {workflows.slice(0, 6).map((wf) => (
                <Link key={wf.id} href={`/workflows/${wf.id}`} className="block">
                  <Panel interactive className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2.5">
                        <StatusIndicator
                          tone={getWorkflowStatusTone(wf.status)}
                          pulse={wf.status === "RUNNING"}
                        />
                        <h3 className="text-sm font-medium text-[#f5f3ef] truncate">{wf.title}</h3>
                      </div>
                      <p className="mt-1 text-xs text-[#727a88] line-clamp-1">{wf.objective}</p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <Badge tone={getWorkflowStatusTone(wf.status)}>{wf.status}</Badge>
                      <Badge tone="neutral">{wf.execution_mode}</Badge>
                      <span className="font-mono text-[11px] text-[#727a88]">
                        {formatRelativeTime(wf.updated_at ?? wf.created_at)}
                      </span>
                    </div>
                  </Panel>
                </Link>
              ))}
            </div>
          )}
        </div>

        {/* Side status breakdown */}
        <div className="lg:col-span-4 space-y-4">
          <h2 className="font-[family-name:var(--font-display)] text-lg font-medium text-[#f5f3ef]">
            Fleet Readiness
          </h2>
          <Panel className="space-y-4">
            <div className="flex items-center justify-between text-sm">
              <span className="text-[#adb5c2]">Available Agents</span>
              <span className="font-mono text-emerald-400">{availableAgents}</span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-[#adb5c2]">Active Workflows</span>
              <span className="font-mono text-[#e10600]">{activeWorkflows}</span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-[#adb5c2]">Failed Tasks</span>
              <span className="font-mono text-[#f5f3ef] flex items-center gap-1.5">
                {failedTasks > 0 && <XCircle className="h-3.5 w-3.5 text-red-400" />}
                {failedTasks}
              </span>
            </div>
            <div className="telemetry-rule" />
            <div className="text-xs text-[#727a88] leading-relaxed">
              Scuderia never fabricates live production metrics. Values shown here reflect actual
              runtime state when connected.
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
