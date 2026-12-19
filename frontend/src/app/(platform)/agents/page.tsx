"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Bot, Plus, Search, Trash2, Power, RefreshCw } from "lucide-react";
import type { AgentProfile, AgentProtocol, AgentType, CapabilityCategory } from "@contracts";
import { AGENT_PROTOCOLS, AGENT_TYPES, CAPABILITY_CATEGORIES } from "@contracts";
import { RuntimeOfflineBanner } from "@/components/platform/RuntimeOfflineBanner";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Panel } from "@/components/ui/Panel";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { StatusIndicator } from "@/components/ui/StatusIndicator";
import { scuderiaApi } from "@/lib/api/client";
import { useRuntime } from "@/lib/execution/mode";
import { formatRelativeTime, getAgentStatusTone } from "@/lib/utils";

export default function AgentRegistryPage() {
  const { health } = useRuntime();
  const [agents, setAgents] = useState<AgentProfile[]>([]);
  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);

  // Registration form fields
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [agentType, setAgentType] = useState<AgentType>("native");
  const [protocol, setProtocol] = useState<AgentProtocol>("scuderia_native");
  const [endpoint, setEndpoint] = useState("");
  const [capName, setCapName] = useState("research.general");
  const [capCategory, setCapCategory] = useState<CapabilityCategory>("research");
  const [submitting, setSubmitting] = useState(false);

  const loadAgents = useCallback(async () => {
    if (!health.reachable) return;
    setLoading(true);
    setError(null);
    try {
      const list = await scuderiaApi.listAgents();
      setAgents(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load agent registry");
    } finally {
      setLoading(false);
    }
  }, [health.reachable]);

  useEffect(() => {
    if (!health.reachable) return;
    let active = true;
    scuderiaApi
      .listAgents()
      .then((list) => {
        if (active) {
          setAgents(list);
          setError(null);
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Unable to load agent registry");
      });
    return () => {
      active = false;
    };
  }, [health.reachable]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return agents.filter((agent) => {
      const matchesQuery =
        !q ||
        agent.name.toLowerCase().includes(q) ||
        agent.id.toLowerCase().includes(q) ||
        agent.description.toLowerCase().includes(q) ||
        agent.capabilities.some((c) => c.name.toLowerCase().includes(q));
      const matchesCat =
        categoryFilter === "all" ||
        agent.capabilities.some((c) => c.category === categoryFilter);
      return matchesQuery && matchesCat;
    });
  }, [agents, query, categoryFilter]);

  async function handleRegister(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await scuderiaApi.registerAgent({
        name: name.trim(),
        description: description.trim(),
        agent_type: agentType,
        protocol,
        endpoint: endpoint.trim() || null,
        auth_scheme: agentType === "host" ? "host_managed" : "none",
        capabilities: [
          {
            name: capName.trim(),
            category: capCategory,
            description: `${capName.trim()} capability`,
            input_modalities: ["text", "json"],
            output_modalities: ["text", "json"],
            supports_parallel: true,
            supports_streaming: false,
            requires_human_approval: false,
          },
        ],
      });
      setName("");
      setDescription("");
      setEndpoint("");
      setShowForm(false);
      await loadAgents();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Agent registration failed");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleEnabled(agent: AgentProfile) {
    try {
      await scuderiaApi.updateAgent(agent.id, { enabled: !agent.enabled });
      await loadAgents();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update agent");
    }
  }

  async function handleDelete(agentId: string) {
    try {
      await scuderiaApi.deleteAgent(agentId);
      await loadAgents();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to remove agent");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <SectionHeader
          eyebrow="Layer 3 · Registry"
          title="Agent Registry"
          description="Register, inspect, filter, and govern host, native, external, A2A, MCP, and custom integrations. Raw credentials are never displayed."
        />
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void loadAgents()}
            disabled={!health.reachable || loading}
          >
            <RefreshCw className={loading ? "h-3.5 w-3.5 animate-spin" : "h-3.5 w-3.5"} />
            Refresh
          </Button>
          <Button
            variant="primary"
            size="sm"
            disabled={!health.reachable}
            onClick={() => setShowForm((prev) => !prev)}
          >
            <Plus className="h-3.5 w-3.5" />
            Register Agent
          </Button>
        </div>
      </div>

      <RuntimeOfflineBanner />

      {error && (
        <Panel className="border-red-500/30 bg-red-500/[0.06] text-sm text-red-300">{error}</Panel>
      )}

      {showForm && (
        <Panel className="border-[#e10600]/35">
          <h2 className="font-[family-name:var(--font-display)] text-base font-medium text-[#f5f3ef]">
            Register New Agent
          </h2>
          <form onSubmit={(e) => void handleRegister(e)} className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="space-y-1.5 text-xs text-[#adb5c2]">
              <span>Agent Name</span>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Research Analyst Agent"
                className="w-full rounded-sm border border-white/12 bg-[#070708] px-3 py-2 text-sm text-[#f5f3ef]"
              />
            </label>
            <label className="space-y-1.5 text-xs text-[#adb5c2]">
              <span>Endpoint (optional)</span>
              <input
                value={endpoint}
                onChange={(e) => setEndpoint(e.target.value)}
                placeholder="https://agent.example.com/execute"
                className="w-full rounded-sm border border-white/12 bg-[#070708] px-3 py-2 text-sm text-[#f5f3ef]"
              />
            </label>
            <label className="space-y-1.5 text-xs text-[#adb5c2] sm:col-span-2">
              <span>Description</span>
              <textarea
                required
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Specialization, expected outputs, and boundaries"
                className="w-full rounded-sm border border-white/12 bg-[#070708] px-3 py-2 text-sm text-[#f5f3ef]"
              />
            </label>
            <label className="space-y-1.5 text-xs text-[#adb5c2]">
              <span>Agent Type</span>
              <select
                value={agentType}
                onChange={(e) => setAgentType(e.target.value as AgentType)}
                className="w-full rounded-sm border border-white/12 bg-[#070708] px-3 py-2 text-sm text-[#f5f3ef]"
              >
                {AGENT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1.5 text-xs text-[#adb5c2]">
              <span>Protocol</span>
              <select
                value={protocol}
                onChange={(e) => setProtocol(e.target.value as AgentProtocol)}
                className="w-full rounded-sm border border-white/12 bg-[#070708] px-3 py-2 text-sm text-[#f5f3ef]"
              >
                {AGENT_PROTOCOLS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1.5 text-xs text-[#adb5c2]">
              <span>Primary Capability Slug</span>
              <input
                required
                pattern="^[a-z][a-z0-9._-]*$"
                value={capName}
                onChange={(e) => setCapName(e.target.value)}
                className="w-full rounded-sm border border-white/12 bg-[#070708] px-3 py-2 font-mono text-sm text-[#f5f3ef]"
              />
            </label>
            <label className="space-y-1.5 text-xs text-[#adb5c2]">
              <span>Capability Category</span>
              <select
                value={capCategory}
                onChange={(e) => setCapCategory(e.target.value as CapabilityCategory)}
                className="w-full rounded-sm border border-white/12 bg-[#070708] px-3 py-2 text-sm text-[#f5f3ef]"
              >
                {CAPABILITY_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            <div className="sm:col-span-2 flex items-center justify-end gap-2 pt-2">
              <Button variant="ghost" size="sm" onClick={() => setShowForm(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" size="sm" disabled={submitting}>
                {submitting ? "Registering…" : "Save Agent"}
              </Button>
            </div>
          </form>
        </Panel>
      )}

      {/* Search & Filter */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-[#727a88] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search agents by name, ID, or capability…"
            className="w-full rounded-sm border border-white/10 bg-[#0c0d10] pl-9 pr-3 py-2 text-sm text-[#f5f3ef] placeholder:text-[#727a88]"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          aria-label="Filter by capability category"
          className="rounded-sm border border-white/10 bg-[#0c0d10] px-3 py-2 text-sm text-[#f5f3ef]"
        >
          <option value="all">All Capabilities</option>
          {CAPABILITY_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      {/* Agents Grid */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={<Bot className="h-5 w-5" />}
          title={health.reachable ? "No matching agents registered" : "Registry requires runtime"}
          description={
            health.reachable
              ? "Register your first native, external, A2A, MCP, or host agent to begin capability-based scheduling."
              : "Start the Scuderia backend runtime to manage persistent agent registrations."
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((agent) => (
            <Panel key={agent.id} interactive className="flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <StatusIndicator
                        tone={getAgentStatusTone(agent.status)}
                        pulse={agent.status === "running"}
                      />
                      <h3 className="text-sm font-medium text-[#f5f3ef] truncate">{agent.name}</h3>
                    </div>
                    <p className="mt-1 font-mono text-[10px] text-[#727a88] truncate">{agent.id}</p>
                  </div>
                  <Badge tone={agent.enabled ? "success" : "neutral"}>
                    {agent.enabled ? "enabled" : "disabled"}
                  </Badge>
                </div>

                <p className="mt-3 text-xs leading-relaxed text-[#adb5c2] line-clamp-3">
                  {agent.description}
                </p>

                <div className="mt-4 flex flex-wrap gap-1.5">
                  <Badge tone="info">{agent.agent_type}</Badge>
                  <Badge tone="neutral">{agent.protocol}</Badge>
                  {agent.capabilities.map((cap) => (
                    <Badge key={cap.id} tone="neutral">
                      {cap.name}
                    </Badge>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-white/8 flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] text-[#727a88]">
                  Active: {formatRelativeTime(agent.last_active_at)}
                </span>
                <div className="flex items-center gap-1.5">
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={agent.enabled ? "Disable agent" : "Enable agent"}
                    onClick={() => void handleToggleEnabled(agent)}
                  >
                    <Power className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    aria-label="Remove agent"
                    onClick={() => void handleDelete(agent.id)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            </Panel>
          ))}
        </div>
      )}
    </div>
  );
}
