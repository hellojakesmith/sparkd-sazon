import * as React from "react";

import { cn } from "./utils";

/**
 * Earth Performance Input — Spark'd Sazon Style Guidelines
 *
 * Background : var(--sazon-surface) (Sand)
 * Border     : transparent (Soft Sand on focus)
 * Radius     : 14px
 * Height     : 52px minimum (Apple HIG touch target)
 * Padding    : 16px horizontal
 * Font size  : 16px
 */
function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "flex h-[52px] w-full min-w-0",
        "bg-[var(--sazon-surface)] border border-transparent rounded-[14px]",
        "px-4 py-3 text-[16px] text-[var(--sazon-espresso)]",
        "placeholder:text-[var(--sazon-muted)]",
        "outline-none transition-[border-color,box-shadow,background-color,transform] duration-200 ease-out",
        "focus:border-[var(--sazon-border)] focus:ring-2 focus:ring-[var(--sazon-burgundy)]/20 focus:bg-white focus:-translate-y-[1px] focus:shadow-[0_4px_12px_rgb(var(--sazon-burgundy-rgb)/0.08)]",
        "selection:bg-[var(--sazon-burgundy)] selection:text-white",
        "file:text-[var(--sazon-espresso)] file:border-0 file:bg-transparent file:text-sm file:font-medium",
        "disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50",
        "aria-invalid:border-[var(--destructive)] aria-invalid:ring-[var(--destructive)]/20",
        className,
      )}
      {...props}
    />
  );
}

export { Input };