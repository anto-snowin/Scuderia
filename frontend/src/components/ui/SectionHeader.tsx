import { cn } from "@/lib/utils";

export interface SectionHeaderProps {
  eyebrow: string;
  title: string;
  description?: string;
  align?: "left" | "center";
  className?: string;
}

export function SectionHeader({
  eyebrow,
  title,
  description,
  align = "left",
  className,
}: SectionHeaderProps) {
  return (
    <div
      className={cn(
        "flex flex-col gap-3",
        align === "center" ? "items-center text-center max-w-3xl mx-auto" : "max-w-2xl",
        className,
      )}
    >
      <div className="inline-flex items-center gap-2.5">
        <span className="h-[1px] w-6 bg-[#e10600]" aria-hidden="true" />
        <span className="font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-[#adb5c2]">
          {eyebrow}
        </span>
      </div>
      <h2 className="font-[family-name:var(--font-display)] text-3xl sm:text-4xl lg:text-[2.75rem] font-semibold tracking-[-0.03em] leading-[1.08] text-[#f5f3ef]">
        {title}
      </h2>
      {description && (
        <p className="text-sm sm:text-base leading-relaxed text-[#adb5c2]">{description}</p>
      )}
    </div>
  );
}
