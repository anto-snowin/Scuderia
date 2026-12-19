import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "bg-[#e10600] text-[#f5f3ef] border border-[#e10600] hover:bg-[#ff2b24] hover:border-[#ff2b24] shadow-[0_0_24px_-6px_rgba(225,6,0,0.55)]",
  secondary:
    "bg-[#171a20] text-[#f5f3ef] border border-white/14 hover:border-white/30 hover:bg-[#1f232b]",
  ghost:
    "bg-transparent text-[#adb5c2] border border-transparent hover:text-[#f5f3ef] hover:bg-white/[0.05]",
  danger:
    "bg-[#e10600]/12 text-[#ff5f59] border border-[#e10600]/35 hover:bg-[#e10600]/22 hover:border-[#e10600]/60",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: "h-8 px-3 text-xs gap-1.5",
  md: "h-10 px-4 text-sm gap-2",
  lg: "h-12 px-6 text-sm gap-2.5",
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  children: ReactNode;
}

export function Button({
  variant = "secondary",
  size = "md",
  className,
  type = "button",
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        "inline-flex items-center justify-center rounded-sm font-medium tracking-[0.01em] transition-all duration-200 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap",
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}
