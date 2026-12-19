"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { motion, AnimatePresence } from "motion/react";
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  Blocks,
  Bot,
  CheckCircle2,
  Cpu,
  GitBranch,
  Layers,
  Lock,
  Network,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Terminal,
  Workflow,
  Wrench,
} from "lucide-react";
import { LandingNav } from "@/components/layout/LandingNav";
import { RevealSection } from "@/components/motion/RevealSection";
import { Badge } from "@/components/ui/Badge";
import { BrandMark } from "@/components/ui/BrandMark";
import { Button } from "@/components/ui/Button";
import { Panel } from "@/components/ui/Panel";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { StatusIndicator } from "@/components/ui/StatusIndicator";
import { EcosystemFallback } from "@/scenes/EcosystemFallback";
import { cn } from "@/lib/utils";

gsap.registerPlugin(ScrollTrigger);

const HeroEcosystemScene = dynamic(
  () => import("@/scenes/HeroEcosystemScene").then((m) => m.HeroEcosystemScene),
  { ssr: false, loading: () => <EcosystemFallback className="opacity-50" /> },
);

const FAILURE_MODES = [
  {
    code: "01",
    title: "Unbounded Agent Chatter",
    description:
      "Agents pass unstructured prose back and forth without schemas, losing context, duplicating work, and burning tokens with no shared state.",
  },
  {
    code: "02",
    title: "Invisible Dependencies",
    description:
      "Downstream implementation begins before research and architecture contracts stabilize, causing cascading rework and conflicting outputs.",
  },
  {
    code: "03",
    title: "Platform Lock-In",
    description:
      "Host subagents, external REST APIs, A2A services, and MCP tools live in silos with no unified capability contract or fallback execution path.",
  },
  {
    code: "04",
    title: "Unsafe Retries & Silent Failures",
    description:
      "When an agent times out mid-flight, naive loops re-run side-effecting steps blindly instead of tracking attempts, idempotency, and safe reassignment.",
  },
];

const PIT_LOOP = [
  {
    step: "01",
    label: "Decompose",
    detail: "The Scuderia Skill turns an objective into a validated task DAG with capability requirements and approval gates.",
    icon: Sparkles,
  },
  {
    step: "02",
    label: "Match",
    detail: "Capability Matcher pairs each task with enabled host, native, external, or A2A agents respecting concurrency limits.",
    icon: Bot,
  },
  {
    step: "03",
    label: "Schedule",
    detail: "Independent branches dispatch in parallel while dependent tasks wait behind explicit finish-to-start and artifact barriers.",
    icon: GitBranch,
  },
  {
    step: "04",
    label: "Synchronize",
    detail: "Versioned artifacts, context snapshots, and inter-agent messages record into an ordered event stream over SSE.",
    icon: Activity,
  },
  {
    step: "05",
    label: "Recover",
    detail: "Timeouts and failures trigger bounded retries for safe tasks, idempotency checks for side effects, or agent reassignment.",
    icon: RefreshCw,
  },
  {
    step: "06",
    label: "Verify",
    detail: "Verification gates inspect produced outputs before unlocking downstream milestones or finalizing the workflow.",
    icon: ShieldCheck,
  },
];

const ECOSYSTEM_AGENTS = [
  {
    id: "host",
    label: "Host Agents",
    protocol: "host_subagent",
    kind: "Autonomous",
    description:
      "Delegates directly to subagents exposed by your active AI host (Antigravity, Claude Code, Codex, Gemini CLI) without requiring a backend server.",
    capabilities: ["Zero-runtime execution", "Workspace isolation", "Capability probing"],
    icon: Terminal,
  },
  {
    id: "native",
    label: "Native Agents",
    protocol: "scuderia_native",
    kind: "Autonomous",
    description:
      "Workers managed directly by Scuderia's FastAPI runtime implementing the standardized AgentExecutionInterface contract.",
    capabilities: ["Async execution", "Attempt tracking", "Deterministic heartbeats"],
    icon: Cpu,
  },
  {
    id: "external",
    label: "External API",
    protocol: "http_rest",
    kind: "Autonomous",
    description:
      "Connect specialized third-party or internal HTTP agents using secret-reference authentication—never exposing tokens to the frontend.",
    capabilities: ["Credential alias refs", "Signed webhooks", "Timeout enforcement"],
    icon: Network,
  },
  {
    id: "a2a",
    label: "A2A Protocol",
    protocol: "a2a_v1",
    kind: "Autonomous",
    description:
      "Interoperate cleanly with Agent2Agent-compatible agents across organizations, languages, and frameworks.",
    capabilities: ["Task handoff envelopes", "Cross-runtime discovery", "Artifact references"],
    icon: Workflow,
  },
  {
    id: "mcp",
    label: "MCP Tools",
    protocol: "mcp_stdio / mcp_sse",
    kind: "Tool Integration",
    description:
      "Explicitly modeled as tools and contextual resources—never conflated with autonomous decision-making agents.",
    capabilities: ["Scoped tool access", "Least-privilege policies", "Audited invocations"],
    icon: Wrench,
  },
  {
    id: "custom",
    label: "Custom Adapters",
    protocol: "custom",
    kind: "Extensible",
    description:
      "Wrap legacy pipelines, local CLI runners, or domain engines behind the three-method Python/TypeScript execution contract.",
    capabilities: ["execute()", "cancel()", "health_check()"],
    icon: Blocks,
  },
];

const DEMO_STEPS = [
  {
    id: 0,
    label: "Plan Validated",
    caption: "Objective decomposed into a 4-agent DAG with cycle checks passed and parallel branches identified.",
    states: {
      research: "READY",
      architecture: "BLOCKED",
      frontend: "BLOCKED",
      backend: "BLOCKED",
      review: "BLOCKED",
    },
    event: "workflow.planned — DAG verified (0 cycles, 5 tasks, 5 edges)",
  },
  {
    id: 1,
    label: "Research & Spec",
    caption: "Research Agent executes first; Architecture Agent waits on the artifact_barrier for research-brief@v1.",
    states: {
      research: "COMPLETED",
      architecture: "RUNNING",
      frontend: "BLOCKED",
      backend: "BLOCKED",
      review: "BLOCKED",
    },
    event: "barrier.satisfied — research-brief@v1 delivered to Architecture Agent",
  },
  {
    id: 2,
    label: "Parallel Build",
    caption: "Architecture Agent unlocks both Frontend and Backend tasks to execute concurrently within concurrency limits.",
    states: {
      research: "VERIFIED",
      architecture: "VERIFIED",
      frontend: "RUNNING",
      backend: "RUNNING",
      review: "BLOCKED",
    },
    event: "task.started — frontend & backend dispatched in parallel (max_parallel=4)",
  },
  {
    id: 3,
    label: "Failure & Safe Recovery",
    caption: "Simulated timeout on Backend triggers bounded retry after verifying side_effecting=false. No duplicate work on Frontend.",
    states: {
      research: "VERIFIED",
      architecture: "VERIFIED",
      frontend: "COMPLETED",
      backend: "RETRYING",
      review: "BLOCKED",
    },
    event: "recovery.triggered — backend attempt #1 timed out; safe retry #2 queued",
  },
  {
    id: 4,
    label: "Verified Delivery",
    caption: "Both build artifacts clear the multi-input execution barrier. Review Agent verifies outputs and closes the mission.",
    states: {
      research: "VERIFIED",
      architecture: "VERIFIED",
      frontend: "VERIFIED",
      backend: "VERIFIED",
      review: "VERIFIED",
    },
    event: "workflow.completed — All 5 tasks VERIFIED across 4 specialized agents",
  },
] as const;

const ARCH_LAYERS = [
  {
    layer: "L1",
    name: "User Interface",
    module: "frontend/",
    summary: "Next.js App Router, Three.js / R3F 3D command center, React Flow DAG editor, SSE telemetry.",
  },
  {
    layer: "L2",
    name: "Scuderia Agent Skill",
    module: "skills/scuderia/",
    summary: "Objective understanding, task decomposition, delegation policy, plan validation, host execution.",
  },
  {
    layer: "L3",
    name: "Orchestration Engine",
    module: "backend/app/orchestration/",
    summary: "Lifecycle state machine, capability matching, concurrency-bounded scheduling, DAG barriers, recovery.",
  },
  {
    layer: "L4",
    name: "Communication & Sync",
    module: "backend/app/sync/",
    summary: "Agent messages, ordered event log, context snapshots, checksummed versioned artifacts, SSE streams.",
  },
  {
    layer: "L5",
    name: "Agent Execution",
    module: "backend/app/adapters/",
    summary: "Host, Native, External HTTP, A2A, MCP, and Custom adapters sharing one execution contract.",
  },
  {
    layer: "L6",
    name: "Data & Infrastructure",
    module: "backend/app/db/ + core/",
    summary: "SQLAlchemy async persistence (SQLite/PostgreSQL), Alembic migrations, auth, encryption, audit logs.",
  },
];

const EXECUTION_MODES = [
  {
    mode: "Host Execution",
    tag: "mode: host",
    summary: "Use your AI host's built-in subagents and MCP tools immediately—no backend server required.",
    points: ["Zero infrastructure startup", "Local DAG plan validation", "Direct host delegation"],
  },
  {
    mode: "Hybrid Execution",
    tag: "default",
    featured: true,
    summary: "Intelligently pairs host delegation with the optional Scuderia runtime, falling back cleanly if offline.",
    points: ["Automatic runtime detection", "Unified shared contracts", "Best of host + persistent sync"],
  },
  {
    mode: "Runtime Execution",
    tag: "mode: runtime",
    summary: "Connect to the FastAPI runtime for persistent state, external agent fleets, SSE monitoring, and recovery.",
    points: ["SQLite or PostgreSQL storage", "Bounded retries & approvals", "Full audit & analytics history"],
  },
];

function stateTone(status: string): "active" | "success" | "warning" | "info" | "neutral" {
  switch (status) {
    case "RUNNING":
      return "active";
    case "VERIFIED":
    case "COMPLETED":
      return "success";
    case "RETRYING":
    case "BLOCKED":
      return "warning";
    case "READY":
      return "info";
    default:
      return "neutral";
  }
}

export function LandingExperience() {
  const heroSectionRef = useRef<HTMLElement>(null);
  const scrollProgressRef = useRef<number>(0);
  const [selectedAgentId, setSelectedAgentId] = useState<string>("host");
  const [demoStep, setDemoStep] = useState<number>(0);

  const activeAgent =
    ECOSYSTEM_AGENTS.find((item) => item.id === selectedAgentId) ?? ECOSYSTEM_AGENTS[0]!;
  const activeDemo = DEMO_STEPS[demoStep] ?? DEMO_STEPS[0]!;

  useEffect(() => {
    const heroEl = heroSectionRef.current;
    if (!heroEl) return;

    const trigger = ScrollTrigger.create({
      trigger: heroEl,
      start: "top top",
      end: "bottom top",
      scrub: true,
      onUpdate: (self) => {
        scrollProgressRef.current = self.progress;
      },
    });

    return () => trigger.kill();
  }, []);

  return (
    <div className="min-h-screen bg-[#070708] text-[#f5f3ef]">
      <LandingNav />

      <main id="main-content">
        {/* 2. 3D HERO SCENE */}
        <section
          ref={heroSectionRef}
          className="relative flex min-h-[100svh] flex-col justify-between overflow-hidden pt-20 pb-12"
        >
          {/* Subtle grid backdrop */}
          <div className="pointer-events-none absolute inset-0 scuderia-grid opacity-55" aria-hidden="true" />
          <div
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_68%_45%,rgba(225,6,0,0.12)_0%,rgba(7,7,8,0)_48%)]"
            aria-hidden="true"
          />

          {/* Interactive 3D canvas positioned cleanly behind/right on desktop */}
          <div className="absolute inset-0 z-0 lg:left-[26%] opacity-85 lg:opacity-100">
            <HeroEcosystemScene scrollProgressRef={scrollProgressRef} />
          </div>

          {/* Readability gradient veil */}
          <div
            className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-r from-[#070708] via-[#070708]/78 to-transparent lg:w-[68%]"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-32 bg-gradient-to-t from-[#070708] to-transparent"
            aria-hidden="true"
          />

          <div className="relative z-20 mx-auto my-auto w-full max-w-7xl px-5 sm:px-8 pt-10">
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.75, ease: [0.22, 1, 0.36, 1] }}
              className="max-w-2xl"
            >
              <div className="mb-6 inline-flex items-center gap-2.5 rounded-sm border border-white/10 bg-[#0c0d10]/80 px-3 py-1.5 backdrop-blur-md">
                <StatusIndicator tone="active" pulse />
                <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#adb5c2]">
                  Open-Source · Hybrid Coordination Layer
                </span>
              </div>

              <h1 className="font-[family-name:var(--font-display)] text-[clamp(2.6rem,6vw,5.25rem)] font-semibold tracking-[-0.04em] leading-[0.98] text-[#f5f3ef]">
                Different Agents.
                <br />
                One Mission.
                <br />
                <span className="text-[#e10600]">Perfect</span> Coordination.
              </h1>

              <p className="mt-6 max-w-xl text-base sm:text-lg leading-relaxed text-[#adb5c2]">
                Coordinate, synchronize, and orchestrate AI agents across platforms. Transform
                independent intelligence into one unified execution system.
              </p>

              <div className="mt-9 flex flex-wrap items-center gap-3.5">
                <Link href="/dashboard">
                  <Button variant="primary" size="lg">
                    Launch Scuderia
                    <ArrowUpRight className="h-4 w-4" />
                  </Button>
                </Link>
                <a href="#architecture">
                  <Button variant="secondary" size="lg">
                    Explore Architecture
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </a>
              </div>
            </motion.div>
          </div>

          {/* Hero Bottom Telemetry Strip */}
          <div className="relative z-20 mx-auto w-full max-w-7xl px-5 sm:px-8 pt-10">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-px bg-white/8 border border-white/8">
              {[
                { k: "Execution Modes", v: "HOST · RUNTIME · HYBRID" },
                { k: "Canonical Contracts", v: "11 JSON / TS / PY SCHEMAS" },
                { k: "Supported Protocols", v: "HOST · A2A · MCP · REST" },
                { k: "License", v: "APACHE 2.0 OPEN SOURCE" },
              ].map((spec) => (
                <div key={spec.k} className="bg-[#0c0d10]/85 px-4 py-3 backdrop-blur-md">
                  <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#727a88]">
                    {spec.k}
                  </div>
                  <div className="mt-1 font-mono text-[11px] font-medium tracking-[0.06em] text-[#f5f3ef]">
                    {spec.v}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 3. PRODUCT INTRODUCTION */}
        <section id="overview" className="py-24 sm:py-32 px-5 sm:px-8">
          <div className="mx-auto max-w-7xl">
            <RevealSection>
              <div className="grid gap-12 lg:grid-cols-12 items-end">
                <div className="lg:col-span-7">
                  <SectionHeader
                    eyebrow="Product Introduction"
                    title="An F1 pit wall for autonomous AI engineering."
                    description="Every specialized agent excels in its own lane—research, architecture, backend execution, frontend systems, or review. Without a shared coordination protocol, parallel intelligence fractures into chaos. Scuderia synchronizes every handoff, artifact, barrier, and recovery event."
                  />
                </div>
                <div className="lg:col-span-5 space-y-4">
                  <div className="telemetry-rule" />
                  <p className="text-sm leading-relaxed text-[#adb5c2]">
                    Not a chatbot wrapper. Not a single-provider orchestrator. Scuderia enforces
                    explicit DAG dependencies, typed capability matching, versioned artifact
                    exchanges, and hybrid host-or-runtime execution across any compatible AI stack.
                  </p>
                </div>
              </div>
            </RevealSection>
          </div>
        </section>

        {/* 4. THE MULTI-AGENT COORDINATION PROBLEM */}
        <section className="py-20 sm:py-24 px-5 sm:px-8 border-t border-white/6 bg-[#0c0d10]/55">
          <div className="mx-auto max-w-7xl">
            <RevealSection>
              <SectionHeader
                eyebrow="The Problem"
                title="Independent agents fail at the handoffs."
                description="Scaling from one model to a fleet of specialized agents multiplies coordination failures unless the layer between them is engineered for determinism."
              />
            </RevealSection>

            <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {FAILURE_MODES.map((item, idx) => (
                <RevealSection key={item.code} delay={idx * 0.06}>
                  <Panel interactive className="h-full flex flex-col justify-between">
                    <div>
                      <span className="font-mono text-xs text-[#e10600]">{item.code}</span>
                      <h3 className="mt-4 font-[family-name:var(--font-display)] text-lg font-medium tracking-[-0.02em] text-[#f5f3ef]">
                        {item.title}
                      </h3>
                      <p className="mt-2.5 text-sm leading-relaxed text-[#adb5c2]">
                        {item.description}
                      </p>
                    </div>
                  </Panel>
                </RevealSection>
              ))}
            </div>
          </div>
        </section>

        {/* 5. HOW SCUDERIA WORKS */}
        <section id="how-it-works" className="py-24 sm:py-32 px-5 sm:px-8 border-t border-white/6">
          <div className="mx-auto max-w-7xl">
            <RevealSection>
              <SectionHeader
                eyebrow="How Scuderia Works"
                title="Six disciplined stages from objective to verified delivery."
              />
            </RevealSection>

            <div className="mt-14 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {PIT_LOOP.map((stage, idx) => {
                const Icon = stage.icon;
                return (
                  <RevealSection key={stage.step} delay={idx * 0.05}>
                    <Panel interactive className="h-full">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-[11px] tracking-[0.14em] text-[#727a88]">
                          STAGE {stage.step}
                        </span>
                        <Icon className="h-4 w-4 text-[#e10600]" />
                      </div>
                      <h3 className="mt-5 font-[family-name:var(--font-display)] text-xl font-semibold tracking-[-0.02em] text-[#f5f3ef]">
                        {stage.label}
                      </h3>
                      <p className="mt-2 text-sm leading-relaxed text-[#adb5c2]">{stage.detail}</p>
                    </Panel>
                  </RevealSection>
                );
              })}
            </div>
          </div>
        </section>

        {/* 6. AGENT ECOSYSTEM VISUALIZATION */}
        <section
          id="ecosystem"
          className="py-24 sm:py-32 px-5 sm:px-8 border-t border-white/6 bg-[#0c0d10]/55"
        >
          <div className="mx-auto max-w-7xl">
            <RevealSection>
              <SectionHeader
                eyebrow="Agent Ecosystem"
                title="One execution contract across every agent platform."
                description="Inspect how Scuderia connects autonomous agents and tool integrations without conflating their capabilities or permissions."
              />
            </RevealSection>

            <div className="mt-12 grid gap-6 lg:grid-cols-12">
              <div className="lg:col-span-5 flex flex-col gap-2" role="tablist" aria-label="Agent integration types">
                {ECOSYSTEM_AGENTS.map((agent) => {
                  const Icon = agent.icon;
                  const selected = agent.id === selectedAgentId;
                  return (
                    <button
                      key={agent.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setSelectedAgentId(agent.id)}
                      className={cn(
                        "relative flex items-center justify-between rounded-sm border px-4 py-3.5 text-left transition-all cursor-pointer",
                        selected
                          ? "border-[#e10600]/60 bg-[#171a20] text-[#f5f3ef]"
                          : "border-white/8 bg-[#0c0d10]/70 text-[#adb5c2] hover:border-white/20 hover:text-[#f5f3ef]",
                      )}
                    >
                      <span className="flex items-center gap-3">
                        <Icon
                          className={cn("h-4 w-4", selected ? "text-[#e10600]" : "text-[#727a88]")}
                        />
                        <span className="font-medium text-sm">{agent.label}</span>
                      </span>
                      <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#727a88]">
                        {agent.protocol}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="lg:col-span-7">
                <Panel className="h-full min-h-[290px] flex flex-col justify-between p-7">
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={activeAgent.id}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -8 }}
                      transition={{ duration: 0.25 }}
                    >
                      <div className="flex flex-wrap items-center gap-2.5">
                        <Badge tone={activeAgent.kind === "Tool Integration" ? "info" : "active"}>
                          {activeAgent.kind}
                        </Badge>
                        <Badge tone="neutral">{activeAgent.protocol}</Badge>
                      </div>
                      <h3 className="mt-5 font-[family-name:var(--font-display)] text-2xl sm:text-3xl font-semibold tracking-[-0.03em] text-[#f5f3ef]">
                        {activeAgent.label}
                      </h3>
                      <p className="mt-3 text-sm sm:text-base leading-relaxed text-[#adb5c2]">
                        {activeAgent.description}
                      </p>
                      <div className="mt-7 grid gap-2.5 sm:grid-cols-3">
                        {activeAgent.capabilities.map((cap) => (
                          <div
                            key={cap}
                            className="rounded-sm border border-white/8 bg-[#070708]/75 px-3 py-2.5 font-mono text-[11px] text-[#f5f3ef]"
                          >
                            {cap}
                          </div>
                        ))}
                      </div>
                    </motion.div>
                  </AnimatePresence>
                </Panel>
              </div>
            </div>
          </div>
        </section>

        {/* 7. WORKFLOW EXECUTION DEMONSTRATION */}
        <section className="py-24 sm:py-32 px-5 sm:px-8 border-t border-white/6">
          <div className="mx-auto max-w-7xl">
            <RevealSection>
              <div className="flex flex-wrap items-end justify-between gap-4">
                <SectionHeader
                  eyebrow="Execution Walkthrough · Architecture Demo"
                  title="Parallelism, barriers, and safe recovery in motion."
                  description="Step through a simulated 4-agent workflow illustrating how Scuderia coordinates dependencies and recovers cleanly from timeouts."
                />
                <Badge tone="warning">Interactive Architecture Demo</Badge>
              </div>
            </RevealSection>

            <Panel className="mt-10 p-6 sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-6 border-b border-white/8">
                <div className="flex flex-wrap gap-2">
                  {DEMO_STEPS.map((step) => (
                    <button
                      key={step.id}
                      type="button"
                      onClick={() => setDemoStep(step.id)}
                      className={cn(
                        "rounded-sm border px-3 py-1.5 font-mono text-[11px] uppercase tracking-[0.08em] transition-colors cursor-pointer",
                        demoStep === step.id
                          ? "border-[#e10600] bg-[#e10600]/14 text-[#f5f3ef]"
                          : "border-white/10 bg-white/[0.02] text-[#adb5c2] hover:border-white/25",
                      )}
                    >
                      {step.id + 1}. {step.label}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setDemoStep(0)}
                    aria-label="Reset walkthrough"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setDemoStep((prev) => (prev + 1) % DEMO_STEPS.length)}
                  >
                    <Play className="h-3.5 w-3.5" />
                    Next Stage
                  </Button>
                </div>
              </div>

              {/* Structured DAG Flow Row */}
              <div className="mt-8 grid gap-4 md:grid-cols-4 items-center">
                {[
                  { key: "research", label: "Research Agent", output: "research-brief@v1" },
                  { key: "architecture", label: "Architecture Agent", output: "system-spec@v1" },
                ].map((node) => {
                  const st = activeDemo.states[node.key as keyof typeof activeDemo.states];
                  return (
                    <div
                      key={node.key}
                      className="rounded-sm border border-white/12 bg-[#070708]/80 p-4"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-[#f5f3ef]">{node.label}</span>
                        <StatusIndicator tone={stateTone(st)} pulse={st === "RUNNING"} />
                      </div>
                      <div className="mt-3 flex items-center justify-between">
                        <Badge tone={stateTone(st)}>{st}</Badge>
                        <span className="font-mono text-[10px] text-[#727a88]">{node.output}</span>
                      </div>
                    </div>
                  );
                })}

                <div className="space-y-3">
                  {[
                    { key: "frontend", label: "Frontend Build", output: "ui-bundle@v1" },
                    { key: "backend", label: "Backend Build", output: "api-module@v1" },
                  ].map((node) => {
                    const st = activeDemo.states[node.key as keyof typeof activeDemo.states];
                    return (
                      <div
                        key={node.key}
                        className="rounded-sm border border-white/12 bg-[#070708]/80 p-3.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-medium text-[#f5f3ef]">{node.label}</span>
                          <StatusIndicator tone={stateTone(st)} pulse={st === "RUNNING" || st === "RETRYING"} />
                        </div>
                        <div className="mt-2.5 flex items-center justify-between">
                          <Badge tone={stateTone(st)}>{st}</Badge>
                          <span className="font-mono text-[10px] text-[#727a88]">{node.output}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {(() => {
                  const st: string = activeDemo.states.review;
                  return (
                    <div className="rounded-sm border border-white/12 bg-[#070708]/80 p-4">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-[#f5f3ef]">Review Agent</span>
                        <StatusIndicator tone={stateTone(st)} pulse={st === "RUNNING"} />
                      </div>
                      <div className="mt-3 flex items-center justify-between">
                        <Badge tone={stateTone(st)}>{st}</Badge>
                        <span className="font-mono text-[10px] text-[#727a88]">verification@v1</span>
                      </div>
                    </div>
                  );
                })()}
              </div>

              <div className="mt-7 rounded-sm border border-white/8 bg-[#070708] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <p className="text-sm text-[#adb5c2]">{activeDemo.caption}</p>
                <code className="font-mono text-[11px] text-[#e10600] whitespace-nowrap">
                  {activeDemo.event}
                </code>
              </div>
            </Panel>
          </div>
        </section>

        {/* 8. ARCHITECTURE OVERVIEW */}
        <section
          id="architecture"
          className="py-24 sm:py-32 px-5 sm:px-8 border-t border-white/6 bg-[#0c0d10]/55"
        >
          <div className="mx-auto max-w-7xl">
            <RevealSection>
              <SectionHeader
                eyebrow="System Architecture"
                title="Six decoupled layers. One shared contract."
                description="Coordination intelligence remains cleanly separated from execution infrastructure so Scuderia scales cleanly from a local skill to a full runtime."
              />
            </RevealSection>

            <div className="mt-12 divide-y divide-white/8 border-y border-white/8">
              {ARCH_LAYERS.map((item) => (
                <RevealSection key={item.layer}>
                  <div className="grid gap-3 py-6 md:grid-cols-12 items-center transition-colors hover:bg-white/[0.015] px-2">
                    <div className="md:col-span-1 font-mono text-xs font-medium text-[#e10600]">
                      {item.layer}
                    </div>
                    <div className="md:col-span-3 flex items-center gap-2.5">
                      <Layers className="h-4 w-4 text-[#727a88]" />
                      <span className="font-[family-name:var(--font-display)] text-lg font-medium text-[#f5f3ef]">
                        {item.name}
                      </span>
                    </div>
                    <div className="md:col-span-3 font-mono text-xs text-[#adb5c2]">
                      {item.module}
                    </div>
                    <div className="md:col-span-5 text-sm text-[#adb5c2]">{item.summary}</div>
                  </div>
                </RevealSection>
              ))}
            </div>
          </div>
        </section>

        {/* 9. INTEGRATION ECOSYSTEM / EXECUTION MODES */}
        <section className="py-24 sm:py-32 px-5 sm:px-8 border-t border-white/6">
          <div className="mx-auto max-w-7xl">
            <RevealSection>
              <SectionHeader
                eyebrow="Execution Modes"
                title="Useful on day zero. Unstoppable with the runtime."
                description="Choose Host-only execution inside your AI IDE, Runtime mode for persistent fleets, or Hybrid mode (default) to bridge both."
              />
            </RevealSection>

            <div className="mt-12 grid gap-5 lg:grid-cols-3">
              {EXECUTION_MODES.map((item) => (
                <RevealSection key={item.mode}>
                  <Panel
                    className={cn(
                      "h-full flex flex-col justify-between p-7",
                      item.featured && "border-[#e10600]/45 bg-[#12141a]",
                    )}
                  >
                    <div>
                      <Badge tone={item.featured ? "active" : "neutral"}>{item.tag}</Badge>
                      <h3 className="mt-5 font-[family-name:var(--font-display)] text-2xl font-semibold tracking-[-0.02em] text-[#f5f3ef]">
                        {item.mode}
                      </h3>
                      <p className="mt-3 text-sm leading-relaxed text-[#adb5c2]">{item.summary}</p>
                      <ul className="mt-6 space-y-2.5">
                        {item.points.map((pt) => (
                          <li key={pt} className="flex items-center gap-2.5 text-sm text-[#f5f3ef]">
                            <CheckCircle2 className="h-4 w-4 text-[#e10600] shrink-0" />
                            {pt}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </Panel>
                </RevealSection>
              ))}
            </div>
          </div>
        </section>

        {/* 10. OPEN-SOURCE PHILOSOPHY */}
        <section
          id="open-source"
          className="py-24 sm:py-32 px-5 sm:px-8 border-t border-white/6 bg-[#0c0d10]/55"
        >
          <div className="mx-auto max-w-7xl grid gap-12 lg:grid-cols-12 items-center">
            <div className="lg:col-span-6">
              <RevealSection>
                <SectionHeader
                  eyebrow="Open Source · Apache 2.0"
                  title="Infrastructure you own, inspect, and extend."
                  description="No mandatory cloud accounts. No proprietary lock-in. The core Scuderia skill runs completely free without external paid services, backed by transparent contracts and security-first defaults."
                />
              </RevealSection>
            </div>
            <div className="lg:col-span-6 grid gap-4 sm:grid-cols-2">
              {[
                {
                  icon: Lock,
                  title: "Zero Secret Exposure",
                  text: "Credentials remain server-side behind alias references and encrypted storage.",
                },
                {
                  icon: ShieldCheck,
                  title: "Untrusted Output Guard",
                  text: "External agent payloads are strictly schema-validated before downstream handoff.",
                },
                {
                  icon: GitBranch,
                  title: "Canonical Schemas",
                  text: "Single source of truth shared across JSON Schema, TypeScript, and Python.",
                },
                {
                  icon: Cpu,
                  title: "Cross-Platform",
                  text: "Engineered for Windows, macOS, and Linux with SQLite local dev and PostgreSQL parity.",
                },
              ].map((card) => {
                const Icon = card.icon;
                return (
                  <RevealSection key={card.title}>
                    <Panel className="h-full">
                      <Icon className="h-4 w-4 text-[#e10600]" />
                      <h3 className="mt-4 font-[family-name:var(--font-display)] text-base font-medium text-[#f5f3ef]">
                        {card.title}
                      </h3>
                      <p className="mt-1.5 text-xs leading-relaxed text-[#adb5c2]">{card.text}</p>
                    </Panel>
                  </RevealSection>
                );
              })}
            </div>
          </div>
        </section>

        {/* 11. CALL TO ACTION */}
        <section className="py-28 sm:py-36 px-5 sm:px-8 border-t border-white/6 relative overflow-hidden">
          <div
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_50%,rgba(225,6,0,0.14)_0%,rgba(7,7,8,0)_55%)]"
            aria-hidden="true"
          />
          <div className="relative mx-auto max-w-3xl text-center">
            <RevealSection>
              <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#e10600]">
                Mission Control Ready
              </p>
              <h2 className="mt-4 font-[family-name:var(--font-display)] text-4xl sm:text-5xl font-semibold tracking-[-0.035em] text-[#f5f3ef]">
                Deploy your first coordinated workforce.
              </h2>
              <p className="mt-4 text-base text-[#adb5c2]">
                Launch the command center in hybrid mode, register agents, build your task DAG, and
                watch every handoff synchronize in real time.
              </p>
              <div className="mt-9 flex flex-wrap items-center justify-center gap-4">
                <Link href="/dashboard">
                  <Button variant="primary" size="lg">
                    Launch Scuderia
                    <ArrowUpRight className="h-4 w-4" />
                  </Button>
                </Link>
                <Link href="/workflows">
                  <Button variant="secondary" size="lg">
                    Open Workflow Builder
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
              </div>
            </RevealSection>
          </div>
        </section>
      </main>

      {/* 12. FOOTER */}
      <footer className="border-t border-white/8 bg-[#070708] px-5 sm:px-8 py-12">
        <div className="mx-auto max-w-7xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="space-y-2">
            <BrandMark />
            <p className="text-xs text-[#727a88]">
              Different Agents. One Mission. Perfect Coordination.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-6 font-mono text-[11px] uppercase tracking-[0.12em] text-[#727a88]">
            <Link href="/dashboard" className="hover:text-[#f5f3ef] transition-colors">
              Dashboard
            </Link>
            <Link href="/agents" className="hover:text-[#f5f3ef] transition-colors">
              Registry
            </Link>
            <Link href="/workflows" className="hover:text-[#f5f3ef] transition-colors">
              Builder
            </Link>
            <Link href="/live" className="hover:text-[#f5f3ef] transition-colors">
              Live Center
            </Link>
            <span>Apache-2.0</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
