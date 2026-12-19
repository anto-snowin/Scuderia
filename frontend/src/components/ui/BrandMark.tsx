import { cn } from "@/lib/utils";

export interface BrandMarkProps {
  className?: string;
  showWordmark?: boolean;
}

export function BrandMark({ className, showWordmark = true }: BrandMarkProps) {
  return (
    <span className={cn("inline-flex items-center gap-2.5 select-none", className)}>
      <svg
        width="26"
        height="26"
        viewBox="0 0 28 28"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          x="1"
          y="1"
          width="26"
          height="26"
          rx="3"
          fill="#0c0d10"
          stroke="rgba(255,255,255,0.16)"
          strokeWidth="1"
        />
        <path
          d="M6 19.5L11.5 8.5H16.2L10.7 19.5H6Z"
          fill="#f5f3ef"
        />
        <path
          d="M14.2 19.5L19.7 8.5H22.2L16.7 19.5H14.2Z"
          fill="#e10600"
        />
      </svg>
      {showWordmark && (
        <span className="font-[family-name:var(--font-display)] text-[15px] font-semibold uppercase tracking-[0.2em] text-[#f5f3ef]">
          Scuderia
        </span>
      )}
    </span>
  );
}
