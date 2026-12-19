import type { ReactNode } from "react";
import { Panel } from "./Panel";
import { cn } from "@/lib/utils";

export interface MetricTileProps {
  label: string;
  value: string | number;
  hint?: string;
  accent?: boolean;
  icon?: ReactNode;
  className?: string;
}

export function MetricTile({
  label,
  value,
  hint,
  accent = false,
  icon,
  className,
}: MetricTileProps) {
  return (
    <Panel className={cn("relative overflow-hidden", className)}>
      {accent && (
        <span
          className="absolute left-0 top-0 bottom-0 w-[2px] bg-[#e10600]"
          aria-hidden="true"
        />
      )}
      <div className="flex items-start justify-between gap-2">
        <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#727a88]">
          {label}
        </span>
        {icon && <span className="text-[#727a88]">{icon}</span>}
      </div>
      <div className="mt-3 font-[family-name:var(--font-display)] text-3xl font-semibold tracking-[-0.03em] text-[#f5f3ef] tabular-nums">
        {value}
      </div>
      {hint && <p className="mt-1.5 text-xs text-[#727a88]">{hint}</p>}
    </Panel>
  );
}
