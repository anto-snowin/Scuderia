"use client";

import { useEffect, useMemo, useState } from "react";
import { BarChart3 } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { Task, Workflow } from "@contracts";
import { RuntimeOfflineBanner } from "@/components/platform/RuntimeOfflineBanner";
import { EmptyState } from "@/components/ui/EmptyState";
import { MetricTile } from "@/components/ui/MetricTile";
import { Panel } from "@/components/ui/Panel";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { scuderiaApi } from "@/lib/api/client";
import { useRuntime } from "@/lib/execution/mode";

export default function AnalyticsPage() {
  const { health } = useRuntime();
  const [workflows, setWorkflows] = useState<Workflow[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);

  useEffect(() => {
    if (!health.reachable) return;
    Promise.all([scuderiaApi.listWorkflows(), scuderiaApi.listTasks()])
      .then(([wf, ts]) => {
        setWorkflows(wf);
        setTasks(ts);
      })
      .catch(() => undefined);
  }, [health.reachable]);

  const statusDistribution = useMemo(() => {
    const counts = new Map<string, number>();
    tasks.forEach((t) => counts.set(t.status, (counts.get(t.status) ?? 0) + 1));
    return Array.from(counts.entries()).map(([status, count]) => ({ status, count }));
  }, [tasks]);

  const completed = tasks.filter(
    (t) => t.status === "COMPLETED" || t.status === "VERIFIED",
  ).length;
  const retried = tasks.filter((t) => t.attempt_count > 1).length;
  const successRate = tasks.length > 0 ? `${Math.round((completed / tasks.length) * 100)}%` : "—";

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow="Layer 6 · Telemetry"
        title="Analytics"
        description="Operational metrics computed directly from persisted workflows, task attempts, and recovery records."
      />

      <RuntimeOfflineBanner />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricTile label="Workflows Tracked" value={workflows.length} accent />
        <MetricTile label="Total Tasks" value={tasks.length} />
        <MetricTile label="Completion Ratio" value={successRate} />
        <MetricTile label="Retried Tasks" value={retried} hint="Tasks with attempt_count > 1" />
      </div>

      {statusDistribution.length === 0 ? (
        <EmptyState
          icon={<BarChart3 className="h-5 w-5" />}
          title={health.reachable ? "No telemetry recorded yet" : "Runtime required for analytics"}
          description="Execute workflows against the Scuderia runtime to populate live task distribution and utilization charts."
        />
      ) : (
        <Panel className="space-y-4">
          <h2 className="font-[family-name:var(--font-display)] text-base font-medium text-[#f5f3ef]">
            Task Status Distribution
          </h2>
          <div className="h-[320px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={statusDistribution}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                <XAxis
                  dataKey="status"
                  tick={{ fill: "#adb5c2", fontSize: 11 }}
                  axisLine={{ stroke: "rgba(255,255,255,0.12)" }}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: "#adb5c2", fontSize: 11 }}
                  axisLine={{ stroke: "rgba(255,255,255,0.12)" }}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#111317",
                    borderColor: "rgba(255,255,255,0.14)",
                    color: "#f5f3ef",
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="count" fill="#e10600" radius={[2, 2, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      )}
    </div>
  );
}
