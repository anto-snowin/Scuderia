"use client";

import "@xyflow/react/dist/style.css";
import { useMemo } from "react";
import {
  Background,
  BackgroundVariant,
  Controls,
  Handle,
  Position,
  ReactFlow,
  type Edge,
  type Node,
  type NodeProps,
} from "@xyflow/react";
import type { Task, TaskDependency, TaskStatus } from "@contracts";
import { Badge } from "@/components/ui/Badge";
import { StatusIndicator } from "@/components/ui/StatusIndicator";
import { getTaskStatusTone } from "@/lib/utils";

interface TaskNodeData extends Record<string, unknown> {
  taskKey: string;
  title: string;
  status: TaskStatus;
  agentLabel: string;
  capabilities: string[];
  attemptCount: number;
  sideEffecting: boolean;
}

type ScuderiaFlowNode = Node<TaskNodeData, "scuderiaTask">;

function ScuderiaTaskNode({ data }: NodeProps<ScuderiaFlowNode>) {
  const tone = getTaskStatusTone(data.status);

  return (
    <div className="w-[240px] rounded-sm border border-white/14 bg-[#111317] p-3.5 shadow-[0_12px_32px_-12px_rgba(0,0,0,0.8)]">
      <Handle
        type="target"
        position={Position.Left}
        className="!h-2.5 !w-2.5 !border-[#111317] !bg-[#adb5c2]"
      />
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#727a88] truncate">
          {data.taskKey}
        </span>
        <StatusIndicator tone={tone} pulse={data.status === "RUNNING"} />
      </div>
      <div className="mt-2 text-sm font-medium text-[#f5f3ef] leading-snug">{data.title}</div>
      <div className="mt-3 flex items-center justify-between gap-2">
        <Badge tone={tone}>{data.status}</Badge>
        <span className="font-mono text-[10px] text-[#727a88] truncate">{data.agentLabel}</span>
      </div>
      {(data.attemptCount > 0 || data.sideEffecting) && (
        <div className="mt-2 pt-2 border-t border-white/8 flex items-center justify-between text-[10px] font-mono text-[#727a88]">
          <span>Attempts: {data.attemptCount}</span>
          {data.sideEffecting && <span className="text-amber-400">SIDE-EFFECT</span>}
        </div>
      )}
      <Handle
        type="source"
        position={Position.Right}
        className="!h-2.5 !w-2.5 !border-[#111317] !bg-[#e10600]"
      />
    </div>
  );
}

const NODE_TYPES = {
  scuderiaTask: ScuderiaTaskNode,
};

function computeTopologicalLevels(tasks: Task[], dependencies: TaskDependency[]): Map<string, number> {
  const byId = new Set(tasks.map((t) => t.id));
  const incoming = new Map<string, number>();
  const children = new Map<string, string[]>();

  tasks.forEach((t) => {
    incoming.set(t.id, 0);
    children.set(t.id, []);
  });

  dependencies.forEach((dep) => {
    if (!byId.has(dep.task_id) || !byId.has(dep.depends_on_task_id)) return;
    incoming.set(dep.task_id, (incoming.get(dep.task_id) ?? 0) + 1);
    children.get(dep.depends_on_task_id)?.push(dep.task_id);
  });

  const level = new Map<string, number>();
  const queue: string[] = [];

  incoming.forEach((deg, id) => {
    if (deg === 0) {
      level.set(id, 0);
      queue.push(id);
    }
  });

  while (queue.length > 0) {
    const current = queue.shift()!;
    const currentLevel = level.get(current) ?? 0;
    for (const next of children.get(current) ?? []) {
      const nextLevel = Math.max(level.get(next) ?? 0, currentLevel + 1);
      level.set(next, nextLevel);
      const deg = (incoming.get(next) ?? 1) - 1;
      incoming.set(next, deg);
      if (deg === 0) queue.push(next);
    }
  }

  tasks.forEach((t) => {
    if (!level.has(t.id)) level.set(t.id, 0);
  });

  return level;
}

export interface WorkflowDagViewProps {
  tasks: Task[];
  dependencies: TaskDependency[];
  onSelectTask?: (task: Task) => void;
  heightClass?: string;
}

export function WorkflowDagView({
  tasks,
  dependencies,
  onSelectTask,
  heightClass = "h-[460px]",
}: WorkflowDagViewProps) {
  const { nodes, edges } = useMemo(() => {
    const levels = computeTopologicalLevels(tasks, dependencies);
    const columns = new Map<number, Task[]>();

    tasks.forEach((task) => {
      const col = levels.get(task.id) ?? 0;
      const list = columns.get(col) ?? [];
      list.push(task);
      columns.set(col, list);
    });

    const computedNodes: ScuderiaFlowNode[] = [];
    Array.from(columns.entries())
      .sort(([a], [b]) => a - b)
      .forEach(([col, colTasks]) => {
        colTasks.forEach((task, row) => {
          computedNodes.push({
            id: task.id,
            type: "scuderiaTask",
            position: { x: col * 310 + 24, y: row * 165 + 24 },
            data: {
              taskKey: task.key,
              title: task.title,
              status: task.status,
              agentLabel: task.assigned_agent_id ?? task.preferred_agent_id ?? "unassigned",
              capabilities: task.required_capabilities,
              attemptCount: task.attempt_count,
              sideEffecting: task.side_effecting,
            },
          });
        });
      });

    const computedEdges: Edge[] = dependencies.map((dep) => ({
      id: dep.id,
      source: dep.depends_on_task_id,
      target: dep.task_id,
      animated: dep.dependency_type === "artifact_barrier",
      label: dep.dependency_type === "artifact_barrier" ? "artifact" : undefined,
      style: {
        stroke:
          dep.dependency_type === "approval_gate"
            ? "#f59e0b"
            : dep.dependency_type === "artifact_barrier"
              ? "#e10600"
              : "rgba(255,255,255,0.28)",
        strokeWidth: 1.5,
      },
      labelStyle: {
        fill: "#adb5c2",
        fontSize: 10,
        fontFamily: "var(--font-mono)",
      },
      labelBgStyle: {
        fill: "#0c0d10",
      },
    }));

    return { nodes: computedNodes, edges: computedEdges };
  }, [tasks, dependencies]);

  return (
    <div
      className={`w-full rounded-sm border border-white/10 bg-[#070708] overflow-hidden ${heightClass}`}
    >
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={NODE_TYPES}
        fitView
        fitViewOptions={{ padding: 0.25 }}
        proOptions={{ hideAttribution: true }}
        onNodeClick={(_event, node) => {
          const found = tasks.find((t) => t.id === node.id);
          if (found) onSelectTask?.(found);
        }}
      >
        <Background
          variant={BackgroundVariant.Dots}
          gap={22}
          size={1}
          color="rgba(255,255,255,0.08)"
        />
        <Controls className="!bg-[#111317] !border-white/10 !rounded-sm" />
      </ReactFlow>
    </div>
  );
}
