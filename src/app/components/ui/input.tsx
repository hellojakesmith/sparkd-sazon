import * as React from "react";

import { cn } from "./utils";

/**
 * Earth Performance Input — Nutra Vida Style Guidelines
 *
 * Background : #F5F5F5 (Sand)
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
        "bg-[#F5F5F5] border border-transparent rounded-[14px]",
        "px-4 py-3 text-[16px] text-[#1A1A1A]",
        "placeholder:text-[#6B7280]",
        "outline-none transition-[border-color,box-shadow,background-color,transform] duration-200 ease-out",
        "focus:border-[#EDE6DF] focus:ring-2 focus:ring-[#2F5D50]/20 focus:bg-white focus:-translate-y-[1px] focus:shadow-[0_4px_12px_rgba(47,93,80,0.08)]",
        "selection:bg-[#2F5D50] selection:text-white",
        "file:text-[#1A1A1A] file:border-0 file:bg-transparent file:text-sm file:font-medium",
        "disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50",
        "aria-invalid:border-[#A94442] aria-invalid:ring-[#A94442]/20",
        className,
      )}
      {...props}
    />
  );
}

export { Input };