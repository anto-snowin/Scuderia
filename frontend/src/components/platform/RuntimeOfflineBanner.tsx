"use client";

import Link from "next/link";
import { RefreshCw, ServerOff, Terminal } from "lucide-react";
import { Panel } from "@/components/ui/Panel";
import { Button } from "@/components/ui/Button";
import { useRuntime } from "@/lib/execution/mode";

export function RuntimeOfflineBanner() {
  const { executionMode, health, checking, refreshHealth } = useRuntime();

  if (health.reachable) return null;

  const isHostOnly = executionMode === "host";

  return (
    <Panel className="mb-6 border-amber-500/25 bg-amber-500/[0.04] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div className="flex items-start gap-3">
        {isHostOnly ? (
          <Terminal className="h-4 w-4 text-sky-400 mt-0.5 shrink-0" />
        ) : (
          <ServerOff className="h-4 w-4 text-amber-400 mt-0.5 shrink-0" />
        )}
        <div>
          <h3 className="text-sm font-medium text-[#f5f3ef]">
            {isHostOnly
              ? "Running in Host Execution Mode"
              : "Scuderia Runtime Unavailable — Host Fallback Active"}
          </h3>
          <p className="mt-0.5 text-xs text-[#adb5c2]">
            {isHostOnly
              ? "Connect to the optional FastAPI runtime in Settings to persist workflows, external agents, and live SSE event streams."
              : "No backend runtime responded at the configured API URL. Start the backend with scripts/dev.ps1 or switch to Host Mode."}
          </p>
        </div>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        {!isHostOnly && (
          <Button
            size="sm"
            variant="secondary"
            disabled={checking}
            onClick={() => void refreshHealth()}
          >
            <RefreshCw className={checking ? "h-3.5 w-3.5 animate-spin" : "h-3.5 w-3.5"} />
            Retry
          </Button>
        )}
        <Link href="/settings">
          <Button size="sm" variant="ghost">
            Settings
          </Button>
        </Link>
      </div>
    </Panel>
  );
}
