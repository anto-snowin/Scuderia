import { cn, type StatusTone } from "@/lib/utils";

const DOT_COLOR: Record<StatusTone, string> = {
  active: "bg-[#e10600]",
  success: "bg-emerald-400",
  warning: "bg-amber-400",
  danger: "bg-red-500",
  info: "bg-sky-400",
  neutral: "bg-[#727a88]",
};

export interface StatusIndicatorProps {
  tone: StatusTone;
  label?: string;
  pulse?: boolean;
  className?: string;
}

export function StatusIndicator({
  tone,
  label,
  pulse = false,
  className,
}: StatusIndicatorProps) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <span className="relative flex h-2 w-2 shrink-0">
        {pulse && (
          <span
            className={cn(
              "absolute inline-flex h-full w-full animate-ping rounded-full opacity-75",
              DOT_COLOR[tone],
            )}
          />
        )}
        <span className={cn("relative inline-flex h-2 w-2 rounded-full", DOT_COLOR[tone])} />
      </span>
      {label && (
        <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#adb5c2]">
          {label}
        </span>
      )}
    </span>
  );
}
