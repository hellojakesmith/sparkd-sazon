import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "./utils";

/**
 * Spark'd Sazon Button — warm neutrals, burgundy, gold
 *
 * Primary  : Forest Green bg (var(--sazon-burgundy)), white text, 28px radius, 52px height
 * Secondary: Soft Sand bg (var(--sazon-border)), Charcoal text
 * Accent   : Clay bg (var(--sazon-gold)), white text
 *
 * All sizes meet the Apple HIG 48×48px minimum tap target.
 * Active state scales to 0.97 for haptic-like press feedback.
 */
const buttonVariants = cva(
  [
    "inline-flex items-center justify-center gap-2 whitespace-nowrap font-semibold",
    "transition-all duration-150 ease-[cubic-bezier(0.4,0,0.2,1)]",
    "active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50",
    "outline-none focus-visible:ring-2 focus-visible:ring-[var(--sazon-burgundy)]/50 focus-visible:ring-offset-2",
    "[&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-5 [&_svg]:shrink-0 shrink-0",
  ],
  {
    variants: {
      variant: {
        // Primary — Forest Green (main action)
        default:
          "bg-[var(--sazon-burgundy)] text-white hover:bg-[var(--sazon-burgundy-deep)] rounded-[28px]",
        // Exotic — burgundy leopard (theme.css), primary CTAs only
        exotic:
          "sazon-leopard-cta rounded-[28px]",
        // Destructive
        destructive:
          "bg-[var(--destructive)] text-white hover:bg-[var(--sazon-burgundy-deep)] rounded-[28px]",
        // Outline — Forest Green border
        outline:
          "border border-[var(--sazon-burgundy)] bg-transparent text-[var(--sazon-burgundy)] hover:bg-[var(--sazon-burgundy)]/5 rounded-[28px]",
        // Secondary — Soft Sand
        secondary:
          "bg-[var(--sazon-border)] text-[var(--sazon-espresso)] hover:bg-[var(--sazon-border)] rounded-[28px]",
        // Accent — Clay
        accent:
          "bg-[var(--sazon-gold)] text-white hover:bg-[var(--sazon-gold-deep)] rounded-[28px]",
        // Ghost — transparent, no border
        ghost:
          "bg-transparent text-[var(--sazon-burgundy)] hover:bg-[var(--sazon-burgundy)]/10 rounded-[20px]",
        // Link style
        link: "text-[var(--sazon-burgundy)] underline-offset-4 hover:underline rounded-none",
      },
      size: {
        // Default — 52px (primary iPhone touch target per Apple HIG)
        default: "h-[52px] px-7 text-[16px]",
        // Large — 56px for hero / onboarding CTAs
        lg: "h-[56px] px-8 text-[17px]",
        // Small — 48px to meet HIG minimum
        sm: "h-12 px-5 text-[14px]",
        // Icon — 48×48 square
        icon: "size-12 rounded-[20px]",
        // Compact icon — 40px (use only inside already-padded containers)
        "icon-sm": "size-10 rounded-[16px] text-[14px]",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
  }) {
  const Comp = asChild ? Slot : "button";

  return (
    <Comp
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
