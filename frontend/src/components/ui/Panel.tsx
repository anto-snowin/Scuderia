import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface PanelProps extends HTMLAttributes<HTMLDivElement> {
  interactive?: boolean;
  padded?: boolean;
  children: ReactNode;
}

export function Panel({
  interactive = false,
  padded = true,
  className,
  children,
  ...props
}: PanelProps) {
  return (
    <div
      className={cn(
        "rounded-sm",
        interactive ? "scuderia-surface-interactive" : "scuderia-surface",
        padded && "p-5",
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}
