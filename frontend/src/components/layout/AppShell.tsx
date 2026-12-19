"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import {
  Activity,
  BarChart3,
  Bot,
  GitBranch,
  LayoutDashboard,
  Menu,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  Settings,
  X,
} from "lucide-react";
import { BrandMark } from "@/components/ui/BrandMark";
import { Badge } from "@/components/ui/Badge";
import { StatusIndicator } from "@/components/ui/StatusIndicator";
import { useRuntime } from "@/lib/execution/mode";
import { cn } from "@/lib/utils";

const PLATFORM_NAV = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/agents", label: "Agent Registry", icon: Bot },
  { href: "/workflows", label: "Workflow Builder", icon: GitBranch },
  { href: "/live", label: "Live Execution", icon: Activity },
  { href: "/messages", label: "Comms Center", icon: MessageSquare },
  { href: "/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { executionMode, effectiveMode, health, checking, refreshHealth } = useRuntime();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const runtimeTone = health.reachable
    ? "success"
    : executionMode === "host"
      ? "info"
      : "warning";

  const runtimeLabel = health.reachable
    ? "Runtime Online"
    : executionMode === "host"
      ? "Host Mode"
      : "Fallback: Host";

  const renderSidebarContent = (isMobile = false) => (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center justify-between border-b border-white/8 px-4">
        <Link href="/" className="overflow-hidden">
          <BrandMark showWordmark={isMobile || !collapsed} />
        </Link>
        {isMobile ? (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="text-[#adb5c2] hover:text-[#f5f3ef]"
            aria-label="Close sidebar"
          >
            <X className="h-4 w-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setCollapsed((prev) => !prev)}
            className="text-[#727a88] hover:text-[#f5f3ef] transition-colors cursor-pointer"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1" aria-label="Platform navigation">
        {PLATFORM_NAV.map((item) => {
          const Icon = item.icon;
          const active =
            pathname === item.href ||
            (item.href !== "/dashboard" && pathname.startsWith(`${item.href}/`));
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              title={collapsed && !isMobile ? item.label : undefined}
              className={cn(
                "group relative flex items-center gap-3 rounded-sm px-3 py-2.5 text-sm font-medium transition-colors",
                active
                  ? "bg-white/[0.06] text-[#f5f3ef]"
                  : "text-[#adb5c2] hover:bg-white/[0.03] hover:text-[#f5f3ef]",
              )}
            >
              {active && (
                <span
                  className="absolute left-0 top-1.5 bottom-1.5 w-[2px] bg-[#e10600]"
                  aria-hidden="true"
                />
              )}
              <Icon
                className={cn(
                  "h-4 w-4 shrink-0 transition-colors",
                  active ? "text-[#e10600]" : "text-[#727a88] group-hover:text-[#adb5c2]",
                )}
              />
              {(isMobile || !collapsed) && <span className="truncate">{item.label}</span>}
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-white/8 p-4">
        <div
          className={cn(
            "rounded-sm border border-white/8 bg-[#070708]/70 p-3",
            collapsed && !isMobile && "flex justify-center p-2",
          )}
        >
          {collapsed && !isMobile ? (
            <StatusIndicator tone={runtimeTone} pulse={health.reachable} />
          ) : (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <StatusIndicator
                  tone={runtimeTone}
                  label={runtimeLabel}
                  pulse={health.reachable}
                />
                <button
                  type="button"
                  onClick={() => void refreshHealth()}
                  className="text-[#727a88] hover:text-[#f5f3ef] transition-colors cursor-pointer"
                  aria-label="Refresh runtime health"
                  disabled={checking}
                >
                  <RefreshCw className={cn("h-3.5 w-3.5", checking && "animate-spin")} />
                </button>
              </div>
              <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-[0.08em] text-[#727a88]">
                <span>Policy: {executionMode}</span>
                <span>Active: {effectiveMode}</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#070708] text-[#f5f3ef] flex">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          "hidden lg:block shrink-0 border-r border-white/8 bg-[#0c0d10] transition-[width] duration-250",
          collapsed ? "w-[72px]" : "w-[252px]",
        )}
      >
        <div className="sticky top-0 h-screen">{renderSidebarContent(false)}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-[264px] max-w-[82vw] bg-[#0c0d10] border-r border-white/10">
            {renderSidebarContent(true)}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-white/8 bg-[#070708]/88 px-4 sm:px-6 backdrop-blur-md">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden inline-flex h-9 w-9 items-center justify-center rounded-sm border border-white/12 text-[#f5f3ef]"
              aria-label="Open platform menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="hidden sm:flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.12em] text-[#727a88]">
              <span>Operations</span>
              <span>/</span>
              <span className="text-[#f5f3ef] truncate">
                {PLATFORM_NAV.find(
                  (item) =>
                    pathname === item.href ||
                    (item.href !== "/dashboard" && pathname.startsWith(`${item.href}/`)),
                )?.label ?? "Workflow Detail"}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Badge tone={health.reachable ? "success" : "warning"}>
              {health.reachable ? `API ${health.version}` : "Runtime Offline"}
            </Badge>
            <Badge tone="neutral">{effectiveMode}</Badge>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
