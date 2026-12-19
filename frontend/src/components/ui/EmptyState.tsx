import type { ReactNode } from "react";
import { Panel } from "./Panel";
import { cn } from "@/lib/utils";

export interface EmptyStateProps {
  icon?: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({ icon, title, description, action, className }: EmptyStateProps) {
  return (
    <Panel
      className={cn(
        "flex flex-col items-center justify-center text-center py-12 px-6 border-dashed border-white/12",
        className,
      )}
    >
      {icon && (
        <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-sm border border-white/10 bg-white/[0.03] text-[#adb5c2]">
          {icon}
        </div>
      )}
      <h3 className="font-[family-name:var(--font-display)] text-base font-medium text-[#f5f3ef]">
        {title}
      </h3>
      <p className="mt-1.5 max-w-md text-xs sm:text-sm leading-relaxed text-[#727a88]">
        {description}
      </p>
      {action && <div className="mt-5">{action}</div>}
    </Panel>
  );
}
