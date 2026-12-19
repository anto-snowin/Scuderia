"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Pause, Play, RefreshCw, Square } from "lucide-react";
import type { AgentMessage, ScuderiaEvent, Task, Workflow } from "@contracts";
import { RuntimeOfflineBanner } from "@/components/platform/RuntimeOfflineBanner";
import { WorkflowDagView } from "@/components/platform/WorkflowDagView";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Panel } from "@/components/ui/Panel";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { StatusIndicator } from "@/components/ui/StatusIndicator";
import { scuderiaApi } from "@/lib/api/client";
import { useRuntime } from "@/lib/execution/mode";
import { formatRelativeTime, getTaskStatusTone, getWorkflowStatusTone } from "@/lib/utils";

export default function WorkflowDetailPage() {
  const params = useParams<{ id: string }>();
  const workflowId = params.id;
  const { health } = useRuntime();

  const [workflow, setWorkflow] = useState<Workflow | null>(null);
  const [events, setEvents] = useState<ScuderiaEvent[]>([]);
  const [messages, setMessages] = useState<AgentMessage[]>([]);
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    if (!health.reachable || !workflowId) return;
    setLoading(true);
    setError(null);
    try {
      const [wf, ev, msg] = await Promise.all([
        scuderiaApi.getWorkflow(workflowId),
        scuderiaApi.listWorkflowEvents(workflowId, 0),
        scuderiaApi.listWorkflowMessages(workflowId),
      ]);
      setWorkflow(wf);
      setEvents(ev);
      setMessages(msg);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load workflow details");
    } finally {
      setLoading(false);
    }
  }, [health.reachable, workflowId]);

  useEffect(() => {
    if (!health.reachable || !workflowId) return;
    let active = true;
    Promise.all([
      scuderiaApi.getWorkflow(workflowId),
      scuderiaApi.listWorkflowEvents(workflowId, 0),
      scuderiaApi.listWorkflowMessages(workflowId),
    ])
      .then(([wf, ev, msg]) => {
        if (!active) return;
        setWorkflow(wf);
        setEvents(ev);
        setMessages(msg);
        setError(null);
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : "Unable to load workflow details");
        }
      });
    return () => {
      active = false;
    };
  }, [health.reachable, workflowId]);

  useEffect(() => {
    if (!health.reachable || !workflowId) return;
    return scuderiaApi.subscribeWorkflowEvents(workflowId, (ev) => {
      setEvents((prev) => (prev.some((e) => e.id === ev.id) ? prev : [...prev, ev]));
      void scuderiaApi.getWorkflow(workflowId).then(setWorkflow).catch(() => undefined);
    });
  }, [health.reachable, workflowId]);

  async function runAction(action: "execute" | "pause" | "resume" | "cancel") {
    if (!workflowId) return;
    setError(null);
    try {
      const updated =
        action === "execute"
          ? await scuderiaApi.executeWorkflow(workflowId)
          : action === "pause"
            ? await scuderiaApi.pauseWorkflow(workflowId)
            : action === "resume"
              ? await scuderiaApi.resumeWorkflow(workflowId)
              : await scuderiaApi.cancelWorkflow(workflowId);
      setWorkflow(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : `Failed to ${action} workflow`);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-1.5 font-mono text-xs text-[#adb5c2] hover:text-[#f5f3ef]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Dashboard
        </Link>
      </div>

      <RuntimeOfflineBanner />

      {error && (
        <Panel className="border-red-500/30 bg-red-500/[0.06] text-sm text-red-300">{error}</Panel>
      )}

      {workflow && (
        <>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <SectionHeader
              eyebrow={`Workflow · ${workflow.id}`}
              title={workflow.title}
              description={workflow.objective}
            />
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={getWorkflowStatusTone(workflow.status)}>{workflow.status}</Badge>
              <Badge tone="neutral">{workflow.execution_mode}</Badge>
              <Button size="sm" variant="ghost" onClick={() => void loadAll()} disabled={loading}>
                <RefreshCw className={loading ? "h-3.5 w-3.5 animate-spin" : "h-3.5 w-3.5"} />
              </Button>
              {(workflow.status === "READY" || workflow.status === "CREATED") && (
                <Button size="sm" variant="primary" onClick={() => void runAction("execute")}>
                  <Play className="h-3.5 w-3.5" />
                  Execute
                </Button>
              )}
              {workflow.status === "RUNNING" && (
                <Button size="sm" variant="secondary" onClick={() => void runAction("pause")}>
                  <Pause className="h-3.5 w-3.5" />
                  Pause
                </Button>
              )}
              {workflow.status === "PAUSED" && (
                <Button size="sm" variant="primary" onClick={() => void runAction("resume")}>
                  <Play className="h-3.5 w-3.5" />
                  Resume
                </Button>
              )}
              {["RUNNING", "PAUSED", "READY", "WAITING_FOR_APPROVAL"].includes(workflow.status) && (
                <Button size="sm" variant="danger" onClick={() => void runAction("cancel")}>
                  <Square className="h-3.5 w-3.5" />
                  Cancel
                </Button>
              )}
            </div>
          </div>

          <WorkflowDagView
            tasks={workflow.tasks}
            dependencies={workflow.dependencies}
            onSelectTask={setSelectedTask}
            heightClass="h-[420px]"
          />

          {selectedTask && (
            <Panel className="border-[#e10600]/35 space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <StatusIndicator tone={getTaskStatusTone(selectedTask.status)} />
                  <span className="font-medium text-sm text-[#f5f3ef]">{selectedTask.title}</span>
                  <span className="font-mono text-xs text-[#727a88]">{selectedTask.key}</span>
                </div>
                <Badge tone={getTaskStatusTone(selectedTask.status)}>{selectedTask.status}</Badge>
              </div>
              <p className="text-xs text-[#adb5c2]">{selectedTask.description}</p>
              <div className="flex flex-wrap gap-3 font-mono text-[11px] text-[#727a88]">
                <span>Agent: {selectedTask.assigned_agent_id ?? "unassigned"}</span>
                <span>Attempts: {selectedTask.attempt_count}</span>
                <span>Capabilities: {selectedTask.required_capabilities.join(", ")}</span>
              </div>
              {selectedTask.error && (
                <div className="rounded-sm bg-red-500/10 border border-red-500/25 px-3 py-2 font-mono text-xs text-red-300">
                  {selectedTask.error.code}: {selectedTask.error.message}
                </div>
              )}
            </Panel>
          )}

          <div className="grid gap-6 lg:grid-cols-2">
            <Panel className="space-y-3">
              <h2 className="font-[family-name:var(--font-display)] text-base font-medium text-[#f5f3ef]">
                Event Timeline ({events.length})
              </h2>
              <div className="max-h-[340px] overflow-y-auto space-y-2 pr-1">
                {events.length === 0 ? (
                  <p className="text-xs text-[#727a88]">No events recorded yet.</p>
                ) : (
                  events.map((ev) => (
                    <div
                      key={ev.id}
                      className="rounded-sm border border-white/8 bg-[#070708]/70 px-3 py-2 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[#e10600]">#{ev.sequence_number} {ev.event_type}</span>
                        <span className="font-mono text-[10px] text-[#727a88]">
                          {formatRelativeTime(ev.timestamp)}
                        </span>
                      </div>
                      <div className="mt-1 font-mono text-[10px] text-[#adb5c2]">
                        source: {ev.source}
                        {ev.task_id ? ` · task: ${ev.task_id}` : ""}
                        {ev.agent_id ? ` · agent: ${ev.agent_id}` : ""}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </Panel>

            <Panel className="space-y-3">
              <h2 className="font-[family-name:var(--font-display)] text-base font-medium text-[#f5f3ef]">
                Agent Messages ({messages.length})
              </h2>
              <div className="max-h-[340px] overflow-y-auto space-y-2 pr-1">
                {messages.length === 0 ? (
                  <p className="text-xs text-[#727a88]">No inter-agent messages recorded yet.</p>
                ) : (
                  messages.map((msg) => (
                    <div
                      key={msg.id}
                      className="rounded-sm border border-white/8 bg-[#070708]/70 px-3 py-2.5 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-[#f5f3ef]">{msg.subject}</span>
                        <Badge tone="neutral">{msg.message_type}</Badge>
                      </div>
                      <p className="text-[#adb5c2]">{msg.content}</p>
                      <div className="font-mono text-[10px] text-[#727a88]">
                        {msg.sender_agent_id} → {msg.recipient_agent_id ?? "broadcast"}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </Panel>
          </div>
        </>
      )}
    </div>
  );
}
