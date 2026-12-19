"use client";

import { useEffect, useState } from "react";
import { Activity, Radio } from "lucide-react";
import type { AgentProfile, ScuderiaEvent, Workflow } from "@contracts";
import { RuntimeOfflineBanner } from "@/components/platform/RuntimeOfflineBanner";
import { WorkflowDagView } from "@/components/platform/WorkflowDagView";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { Panel } from "@/components/ui/Panel";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { StatusIndicator } from "@/components/ui/StatusIndicator";
import { scuderiaApi } from "@/lib/api/client";
import { useRuntime } from "@/lib/execution/mode";
import { formatRelativeTime, getAgentStatusTone, getWorkflowStatusTone } from "@/lib/utils";

export default function LiveExecutionPage() {
  const { health } = useRuntime();
  const [workflows, setWorkflows] = useState<Workflow[]>([]);
  const [agents, setAgents] = useState<AgentProfile[]>([]);
  const [selectedId, setSelectedId] = useState<string>("");
  const [events, setEvents] = useState<ScuderiaEvent[]>([]);
  const [streaming, setStreaming] = useState(false);

  useEffect(() => {
    if (!health.reachable) return;
    Promise.all([scuderiaApi.listWorkflows(), scuderiaApi.listAgents()])
      .then(([wfList, agentList]) => {
        setWorkflows(wfList);
        setAgents(agentList);
        if (wfList.length > 0 && !selectedId) {
          const running = wfList.find((w) => w.status === "RUNNING");
          setSelectedId((running ?? wfList[0]!).id);
        }
      })
      .catch(() => undefined);
  }, [health.reachable, selectedId]);

  useEffect(() => {
    if (!health.reachable || !selectedId) {
      return;
    }

    let cancelled = false;
    scuderiaApi
      .listWorkflowEvents(selectedId, 0)
      .then((history) => {
        if (!cancelled) {
          setEvents(history);
          setStreaming(true);
        }
      })
      .catch(() => {
        if (!cancelled) setStreaming(false);
      });

    const unsubscribe = scuderiaApi.subscribeWorkflowEvents(
      selectedId,
      (ev) => {
        setStreaming(true);
        setEvents((prev) => (prev.some((item) => item.id === ev.id) ? prev : [...prev, ev]));
        void scuderiaApi.listWorkflows().then(setWorkflows).catch(() => undefined);
        void scuderiaApi.listAgents().then(setAgents).catch(() => undefined);
      },
      { onError: () => setStreaming(false) },
    );

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [health.reachable, selectedId]);

  const activeWorkflow = workflows.find((w) => w.id === selectedId) ?? null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <SectionHeader
          eyebrow="Layer 4 · Mission Control"
          title="Live Execution Center"
          description="Real-time SSE event stream, task dependency graph, and live agent state telemetry."
        />
        <Badge tone={streaming ? "active" : "neutral"}>
          <Radio className="h-3 w-3" />
          {streaming ? "SSE Connected" : "Standby"}
        </Badge>
      </div>

      <RuntimeOfflineBanner />

      {workflows.length === 0 ? (
        <EmptyState
          icon={<Activity className="h-5 w-5" />}
          title={health.reachable ? "No active workflows to monitor" : "Live stream requires runtime"}
          description="Start the FastAPI runtime and launch a workflow to stream real-time SSE task transitions here."
        />
      ) : (
        <div className="grid gap-6 xl:grid-cols-12">
          <div className="xl:col-span-8 space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              {workflows.map((wf) => (
                <button
                  key={wf.id}
                  type="button"
                  onClick={() => setSelectedId(wf.id)}
                  className={`rounded-sm border px-3 py-1.5 text-xs flex items-center gap-2 cursor-pointer transition-colors ${
                    wf.id === selectedId
                      ? "border-[#e10600] bg-[#171a20] text-[#f5f3ef]"
                      : "border-white/10 bg-[#0c0d10] text-[#adb5c2] hover:border-white/25"
                  }`}
                >
                  <StatusIndicator
                    tone={getWorkflowStatusTone(wf.status)}
                    pulse={wf.status === "RUNNING"}
                  />
                  {wf.title}
                </button>
              ))}
            </div>

            {activeWorkflow && (
              <WorkflowDagView
                tasks={activeWorkflow.tasks}
                dependencies={activeWorkflow.dependencies}
                heightClass="h-[460px]"
              />
            )}
          </div>

          <div className="xl:col-span-4 space-y-5">
            <Panel className="space-y-3">
              <h2 className="font-[family-name:var(--font-display)] text-sm font-medium uppercase tracking-[0.08em] text-[#f5f3ef]">
                Agent Fleet Status
              </h2>
              <div className="space-y-2 max-h-[200px] overflow-y-auto">
                {agents.length === 0 ? (
                  <p className="text-xs text-[#727a88]">No agents registered.</p>
                ) : (
                  agents.map((agent) => (
                    <div
                      key={agent.id}
                      className="flex items-center justify-between rounded-sm border border-white/8 bg-[#070708]/70 px-3 py-2 text-xs"
                    >
                      <span className="text-[#f5f3ef] truncate">{agent.name}</span>
                      <StatusIndicator
                        tone={getAgentStatusTone(agent.status)}
                        label={agent.status}
                        pulse={agent.status === "running"}
                      />
                    </div>
                  ))
                )}
              </div>
            </Panel>

            <Panel className="space-y-3">
              <h2 className="font-[family-name:var(--font-display)] text-sm font-medium uppercase tracking-[0.08em] text-[#f5f3ef]">
                Event Stream ({events.length})
              </h2>
              <div className="space-y-2 max-h-[260px] overflow-y-auto pr-1">
                {events.length === 0 ? (
                  <p className="text-xs text-[#727a88]">Awaiting events for this workflow…</p>
                ) : (
                  events
                    .slice()
                    .reverse()
                    .map((ev) => (
                      <div
                        key={ev.id}
                        className="rounded-sm border border-white/8 bg-[#070708]/70 px-3 py-2 text-[11px]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[#e10600]">
                            #{ev.sequence_number} {ev.event_type}
                          </span>
                          <span className="font-mono text-[10px] text-[#727a88]">
                            {formatRelativeTime(ev.timestamp)}
                          </span>
                        </div>
                        <div className="mt-1 font-mono text-[10px] text-[#727a88]">
                          {ev.source}
                          {ev.task_id ? ` · ${ev.task_id}` : ""}
                        </div>
                      </div>
                    ))
                )}
              </div>
            </Panel>
          </div>
        </div>
      )}
    </div>
  );
}
