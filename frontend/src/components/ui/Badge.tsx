import type { ReactNode } from "react";
import { cn, type StatusTone } from "@/lib/utils";

const TONE_CLASSES: Record<StatusTone, string> = {
  active: "bg-[#e10600]/14 text-[#ff6660] border-[#e10600]/35",
  success: "bg-emerald-500/10 text-emerald-400 border-emerald-500/25",
  warning: "bg-amber-500/10 text-amber-300 border-amber-500/25",
  danger: "bg-red-500/14 text-red-400 border-red-500/35",
  info: "bg-sky-500/10 text-sky-300 border-sky-500/25",
  neutral: "bg-white/[0.04] text-[#adb5c2] border-white/10",
};

export interface BadgeProps {
  tone?: StatusTone;
  className?: string;
  children: ReactNode;
}

export function Badge({ tone = "neutral", className, children }: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-sm border px-2 py-0.5 font-mono text-[10px] font-medium uppercase tracking-[0.09em]",
        TONE_CLASSES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
