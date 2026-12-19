"use client";

import { useEffect, useState, type FormEvent } from "react";
import { MessageSquare, Send } from "lucide-react";
import type { AgentMessage, AgentMessageType, Workflow } from "@contracts";
import { AGENT_MESSAGE_TYPES } from "@contracts";
import { RuntimeOfflineBanner } from "@/components/platform/RuntimeOfflineBanner";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Panel } from "@/components/ui/Panel";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { scuderiaApi } from "@/lib/api/client";
import { useRuntime } from "@/lib/execution/mode";
import { formatRelativeTime } from "@/lib/utils";

export default function MessagesPage() {
  const { health } = useRuntime();
  const [workflows, setWorkflows] = useState<Workflow[]>([]);
  const [workflowId, setWorkflowId] = useState("");
  const [messages, setMessages] = useState<AgentMessage[]>([]);
  const [subject, setSubject] = useState("");
  const [content, setContent] = useState("");
  const [messageType, setMessageType] = useState<AgentMessageType>("status_report");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!health.reachable) return;
    scuderiaApi
      .listWorkflows()
      .then((list) => {
        setWorkflows(list);
        if (list.length > 0 && !workflowId) setWorkflowId(list[0]!.id);
      })
      .catch(() => undefined);
  }, [health.reachable, workflowId]);

  useEffect(() => {
    if (!health.reachable || !workflowId) return;
    scuderiaApi
      .listWorkflowMessages(workflowId)
      .then(setMessages)
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load messages"));
  }, [health.reachable, workflowId]);

  async function handleSend(e: FormEvent) {
    e.preventDefault();
    if (!workflowId || !subject.trim() || !content.trim()) return;
    setError(null);
    try {
      const sent = await scuderiaApi.publishMessage({
        workflow_id: workflowId,
        sender_agent_id: "operator",
        message_type: messageType,
        subject: subject.trim(),
        content: content.trim(),
      });
      setMessages((prev) => [...prev, sent]);
      setSubject("");
      setContent("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send message");
    }
  }

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow="Layer 4 · Audit Log"
        title="Communication Center"
        description="Inspect structured inter-agent messages, handoffs, artifact references, and conflict notices per workflow."
      />

      <RuntimeOfflineBanner />

      {error && (
        <Panel className="border-red-500/30 bg-red-500/[0.06] text-sm text-red-300">{error}</Panel>
      )}

      {workflows.length > 0 && (
        <div className="flex items-center gap-3">
          <label className="font-mono text-xs uppercase tracking-[0.12em] text-[#727a88]">
            Workflow
          </label>
          <select
            value={workflowId}
            onChange={(e) => setWorkflowId(e.target.value)}
            className="rounded-sm border border-white/12 bg-[#0c0d10] px-3 py-2 text-sm text-[#f5f3ef]"
          >
            {workflows.map((wf) => (
              <option key={wf.id} value={wf.id}>
                {wf.title}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-8 space-y-3">
          {messages.length === 0 ? (
            <EmptyState
              icon={<MessageSquare className="h-5 w-5" />}
              title={health.reachable ? "No messages in this workflow" : "Runtime required"}
              description="Messages sent between agents and operators during execution are logged here."
            />
          ) : (
            messages.map((msg) => (
              <Panel key={msg.id} className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-medium text-[#f5f3ef]">{msg.subject}</h3>
                  <div className="flex items-center gap-2">
                    <Badge tone="info">{msg.message_type}</Badge>
                    <span className="font-mono text-[10px] text-[#727a88]">
                      {formatRelativeTime(msg.timestamp)}
                    </span>
                  </div>
                </div>
                <p className="text-sm text-[#adb5c2]">{msg.content}</p>
                <div className="flex flex-wrap gap-4 pt-2 border-t border-white/8 font-mono text-[10px] text-[#727a88]">
                  <span>From: {msg.sender_agent_id}</span>
                  <span>To: {msg.recipient_agent_id ?? "broadcast"}</span>
                  {msg.task_id && <span>Task: {msg.task_id}</span>}
                </div>
              </Panel>
            ))
          )}
        </div>

        <div className="lg:col-span-4">
          <Panel>
            <h2 className="font-[family-name:var(--font-display)] text-base font-medium text-[#f5f3ef]">
              Broadcast Operator Note
            </h2>
            <form onSubmit={(e) => void handleSend(e)} className="mt-4 space-y-3">
              <select
                value={messageType}
                onChange={(e) => setMessageType(e.target.value as AgentMessageType)}
                className="w-full rounded-sm border border-white/12 bg-[#070708] px-3 py-2 text-xs text-[#f5f3ef]"
              >
                {AGENT_MESSAGE_TYPES.map((mt) => (
                  <option key={mt} value={mt}>
                    {mt}
                  </option>
                ))}
              </select>
              <input
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Subject"
                className="w-full rounded-sm border border-white/12 bg-[#070708] px-3 py-2 text-sm text-[#f5f3ef]"
              />
              <textarea
                required
                rows={4}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Structured note or guidance for participating agents"
                className="w-full rounded-sm border border-white/12 bg-[#070708] px-3 py-2 text-sm text-[#f5f3ef]"
              />
              <Button
                type="submit"
                variant="primary"
                size="sm"
                className="w-full"
                disabled={!health.reachable || !workflowId}
              >
                <Send className="h-3.5 w-3.5" />
                Send Message
              </Button>
            </form>
          </Panel>
        </div>
      </div>
    </div>
  );
}
