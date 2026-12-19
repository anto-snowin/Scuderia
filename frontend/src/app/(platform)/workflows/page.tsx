"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, type FormEvent } from "react";
import { GitBranch, Play, Plus, Trash2 } from "lucide-react";
import {
  CONTRACT_SCHEMA_VERSION,
  EXECUTION_MODES,
  PRIORITIES,
  type ExecutionMode,
  type Priority,
  type Task,
  type TaskDependency,
} from "@contracts";
import { RuntimeOfflineBanner } from "@/components/platform/RuntimeOfflineBanner";
import { WorkflowDagView } from "@/components/platform/WorkflowDagView";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Panel } from "@/components/ui/Panel";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { scuderiaApi } from "@/lib/api/client";
import { useRuntime } from "@/lib/execution/mode";

interface DraftTask {
  key: string;
  title: string;
  description: string;
  requiredCapability: string;
  priority: Priority;
  sideEffecting: boolean;
  requiresApproval: boolean;
  dependsOnKeys: string[];
}

const DEFAULT_DRAFT_TASKS: DraftTask[] = [
  {
    key: "research",
    title: "Research Requirements & Constraints",
    description: "Analyze problem domain, constraints, and existing references.",
    requiredCapability: "research.general",
    priority: "normal",
    sideEffecting: false,
    requiresApproval: false,
    dependsOnKeys: [],
  },
  {
    key: "architecture",
    title: "Design System Architecture",
    description: "Synthesize technical architecture and interface contracts from research.",
    requiredCapability: "architecture.system",
    priority: "high",
    sideEffecting: false,
    requiresApproval: false,
    dependsOnKeys: ["research"],
  },
  {
    key: "development",
    title: "Implement Solution",
    description: "Execute implementation tasks conforming to the approved specification.",
    requiredCapability: "coding.implementation",
    priority: "high",
    sideEffecting: false,
    requiresApproval: false,
    dependsOnKeys: ["architecture"],
  },
  {
    key: "review",
    title: "Review & Verify Output",
    description: "Validate outputs against objective criteria and quality standards.",
    requiredCapability: "review.verification",
    priority: "high",
    sideEffecting: false,
    requiresApproval: false,
    dependsOnKeys: ["development"],
  },
];

export default function WorkflowBuilderPage() {
  const router = useRouter();
  const { health, executionMode } = useRuntime();

  const [title, setTitle] = useState("Multi-Agent Research & Delivery");
  const [objective, setObjective] = useState(
    "Research a product concept, design its architecture, build the core solution, and verify deliverables.",
  );
  const [requirementsText, setRequirementsText] = useState(
    "Produce structured artifacts\nValidate all dependency barriers before downstream execution",
  );
  const [mode, setMode] = useState<ExecutionMode>(executionMode);
  const [priority, setPriority] = useState<Priority>("normal");
  const [maxParallel, setMaxParallel] = useState<number>(4);
  const [draftTasks, setDraftTasks] = useState<DraftTask[]>(DEFAULT_DRAFT_TASKS);
  const [newTaskKey, setNewTaskKey] = useState("");
  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [newTaskCap, setNewTaskCap] = useState("coding.implementation");
  const [newTaskDep, setNewTaskDep] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { previewTasks, previewDeps } = useMemo(() => {
    const tasks: Task[] = draftTasks.map((dt) => ({
      schema_version: CONTRACT_SCHEMA_VERSION,
      id: dt.key,
      workflow_id: "draft",
      key: dt.key,
      title: dt.title,
      description: dt.description,
      status: dt.dependsOnKeys.length === 0 ? "READY" : "BLOCKED",
      priority: dt.priority,
      required_capabilities: [dt.requiredCapability],
      execution_mode: mode,
      side_effecting: dt.sideEffecting,
      requires_approval: dt.requiresApproval,
      retry_policy: { max_retries: 2, backoff_seconds: 1, allow_retry_side_effects: false },
      timeout_seconds: 300,
      attempt_count: 0,
    }));

    const deps: TaskDependency[] = [];
    draftTasks.forEach((dt) => {
      dt.dependsOnKeys.forEach((depKey) => {
        if (!draftTasks.some((t) => t.key === depKey)) return;
        deps.push({
          schema_version: CONTRACT_SCHEMA_VERSION,
          id: `${depKey}->${dt.key}`,
          workflow_id: "draft",
          task_id: dt.key,
          depends_on_task_id: depKey,
          dependency_type: "finish_to_start",
          condition: "all_succeeded",
        });
      });
    });

    return { previewTasks: tasks, previewDeps: deps };
  }, [draftTasks, mode]);

  function addTask() {
    const key = newTaskKey.trim().toLowerCase().replace(/[^a-z0-9._-]/g, "_");
    if (!key || !newTaskTitle.trim()) return;
    if (draftTasks.some((t) => t.key === key)) {
      setError(`Task key "${key}" already exists.`);
      return;
    }
    setError(null);
    setDraftTasks((prev) => [
      ...prev,
      {
        key,
        title: newTaskTitle.trim(),
        description: newTaskTitle.trim(),
        requiredCapability: newTaskCap.trim() || "custom.task",
        priority: "normal",
        sideEffecting: false,
        requiresApproval: false,
        dependsOnKeys: newTaskDep ? [newTaskDep] : [],
      },
    ]);
    setNewTaskKey("");
    setNewTaskTitle("");
    setNewTaskDep("");
  }

  function removeTask(key: string) {
    setDraftTasks((prev) =>
      prev
        .filter((t) => t.key !== key)
        .map((t) => ({
          ...t,
          dependsOnKeys: t.dependsOnKeys.filter((d) => d !== key),
        })),
    );
  }

  async function submitWorkflow(executeImmediately: boolean) {
    if (!health.reachable) {
      setError("Connect to the Scuderia backend runtime to persist and execute workflows.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const payload = {
        title: title.trim(),
        objective: objective.trim(),
        requirements: requirementsText
          .split("\n")
          .map((line) => line.trim())
          .filter(Boolean),
        execution_mode: mode,
        priority,
        max_parallel_tasks: maxParallel,
        tasks: draftTasks.map((t) => ({
          key: t.key,
          title: t.title,
          description: t.description,
          priority: t.priority,
          required_capabilities: [t.requiredCapability],
          execution_mode: mode,
          side_effecting: t.sideEffecting,
          requires_approval: t.requiresApproval,
        })),
        dependencies: draftTasks.flatMap((t) =>
          t.dependsOnKeys.map((depKey) => ({
            task_key: t.key,
            depends_on_task_key: depKey,
            dependency_type: "finish_to_start",
            condition: "all_succeeded",
          })),
        ),
      };
      const created = await scuderiaApi.createWorkflow(payload);
      if (executeImmediately) {
        await scuderiaApi.executeWorkflow(created.id);
      }
      router.push(`/workflows/${created.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create workflow");
    } finally {
      setSubmitting(false);
    }
  }

  function handleFormSubmit(e: FormEvent) {
    e.preventDefault();
    void submitWorkflow(false);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <SectionHeader
          eyebrow="Layer 2 & 3 · DAG Builder"
          title="Workflow Builder"
          description="Compose objectives, tasks, and explicit DAG dependencies before approving and dispatching execution."
        />
        <Badge tone="info">{draftTasks.length} Tasks · {previewDeps.length} Edges</Badge>
      </div>

      <RuntimeOfflineBanner />

      {error && (
        <Panel className="border-red-500/30 bg-red-500/[0.06] text-sm text-red-300">{error}</Panel>
      )}

      <div className="grid gap-6 xl:grid-cols-12">
        <form onSubmit={handleFormSubmit} className="xl:col-span-5 space-y-5">
          <Panel className="space-y-4">
            <h2 className="font-[family-name:var(--font-display)] text-base font-medium text-[#f5f3ef]">
              Mission Specification
            </h2>
            <label className="block space-y-1.5 text-xs text-[#adb5c2]">
              <span>Workflow Title</span>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-sm border border-white/12 bg-[#070708] px-3 py-2 text-sm text-[#f5f3ef]"
              />
            </label>
            <label className="block space-y-1.5 text-xs text-[#adb5c2]">
              <span>Objective</span>
              <textarea
                required
                rows={3}
                value={objective}
                onChange={(e) => setObjective(e.target.value)}
                className="w-full rounded-sm border border-white/12 bg-[#070708] px-3 py-2 text-sm text-[#f5f3ef]"
              />
            </label>
            <label className="block space-y-1.5 text-xs text-[#adb5c2]">
              <span>Requirements (one per line)</span>
              <textarea
                rows={2}
                value={requirementsText}
                onChange={(e) => setRequirementsText(e.target.value)}
                className="w-full rounded-sm border border-white/12 bg-[#070708] px-3 py-2 text-sm text-[#f5f3ef]"
              />
            </label>
            <div className="grid grid-cols-3 gap-3">
              <label className="block space-y-1.5 text-xs text-[#adb5c2]">
                <span>Mode</span>
                <select
                  value={mode}
                  onChange={(e) => setMode(e.target.value as ExecutionMode)}
                  className="w-full rounded-sm border border-white/12 bg-[#070708] px-2.5 py-2 text-xs text-[#f5f3ef]"
                >
                  {EXECUTION_MODES.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1.5 text-xs text-[#adb5c2]">
                <span>Priority</span>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as Priority)}
                  className="w-full rounded-sm border border-white/12 bg-[#070708] px-2.5 py-2 text-xs text-[#f5f3ef]"
                >
                  {PRIORITIES.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1.5 text-xs text-[#adb5c2]">
                <span>Parallel Cap</span>
                <input
                  type="number"
                  min={1}
                  max={32}
                  value={maxParallel}
                  onChange={(e) => setMaxParallel(Number(e.target.value) || 1)}
                  className="w-full rounded-sm border border-white/12 bg-[#070708] px-2.5 py-2 text-xs text-[#f5f3ef]"
                />
              </label>
            </div>
          </Panel>

          <Panel className="space-y-4">
            <h2 className="font-[family-name:var(--font-display)] text-base font-medium text-[#f5f3ef]">
              Add Task Node
            </h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                value={newTaskKey}
                onChange={(e) => setNewTaskKey(e.target.value)}
                placeholder="key (e.g. docs)"
                className="rounded-sm border border-white/12 bg-[#070708] px-3 py-2 font-mono text-xs text-[#f5f3ef]"
              />
              <input
                value={newTaskCap}
                onChange={(e) => setNewTaskCap(e.target.value)}
                placeholder="capability slug"
                className="rounded-sm border border-white/12 bg-[#070708] px-3 py-2 font-mono text-xs text-[#f5f3ef]"
              />
              <input
                value={newTaskTitle}
                onChange={(e) => setNewTaskTitle(e.target.value)}
                placeholder="Task title"
                className="sm:col-span-2 rounded-sm border border-white/12 bg-[#070708] px-3 py-2 text-xs text-[#f5f3ef]"
              />
              <select
                value={newTaskDep}
                onChange={(e) => setNewTaskDep(e.target.value)}
                className="rounded-sm border border-white/12 bg-[#070708] px-2.5 py-2 text-xs text-[#f5f3ef]"
              >
                <option value="">No prerequisite (parallel root)</option>
                {draftTasks.map((t) => (
                  <option key={t.key} value={t.key}>
                    Depends on: {t.key}
                  </option>
                ))}
              </select>
              <Button variant="secondary" size="sm" onClick={addTask}>
                <Plus className="h-3.5 w-3.5" />
                Add Node
              </Button>
            </div>

            <div className="space-y-2 pt-2">
              {draftTasks.map((t) => (
                <div
                  key={t.key}
                  className="flex items-center justify-between gap-3 rounded-sm border border-white/8 bg-[#070708]/70 px-3 py-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] text-[#e10600]">{t.key}</span>
                      <span className="text-xs text-[#f5f3ef] truncate">{t.title}</span>
                    </div>
                    <div className="font-mono text-[10px] text-[#727a88]">
                      cap: {t.requiredCapability}
                      {t.dependsOnKeys.length > 0 && ` · after: ${t.dependsOnKeys.join(", ")}`}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeTask(t.key)}
                    className="text-[#727a88] hover:text-red-400 cursor-pointer"
                    aria-label={`Remove task ${t.key}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </Panel>

          <div className="flex flex-wrap gap-3">
            <Button
              type="submit"
              variant="secondary"
              disabled={submitting || !health.reachable || draftTasks.length === 0}
            >
              <GitBranch className="h-4 w-4" />
              Save Workflow
            </Button>
            <Button
              variant="primary"
              disabled={submitting || !health.reachable || draftTasks.length === 0}
              onClick={() => void submitWorkflow(true)}
            >
              <Play className="h-4 w-4" />
              {submitting ? "Dispatching…" : "Approve & Execute"}
            </Button>
          </div>
        </form>

        <div className="xl:col-span-7 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-[family-name:var(--font-display)] text-base font-medium text-[#f5f3ef]">
              Interactive DAG Preview
            </h2>
            <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#727a88]">
              React Flow · Live Topology
            </span>
          </div>
          <WorkflowDagView tasks={previewTasks} dependencies={previewDeps} heightClass="h-[580px]" />
        </div>
      </div>
    </div>
  );
}
