import { useReducedMotion } from 'motion/react';
import type { Transition, Variant } from 'motion/react';

// ─── Spring Presets ──────────────────────────────────────────────────────────
// Five canonical springs covering every interaction type in the app.

export const spring = {
  /** Tab pills, button feedback, quick interactions */
  snappy: { type: 'spring', stiffness: 380, damping: 28, mass: 0.6 } as const,
  /** Layout transitions, card morphs, sheet animations */
  smooth: { type: 'spring', stiffness: 280, damping: 30, mass: 0.7 } as const,
  /** Celebratory: hearts, streaks, success states (lower damping = playful overshoot) */
  bouncy: { type: 'spring', stiffness: 340, damping: 18, mass: 0.8 } as const,
  /** Page-level fades, background transitions, subtle entrances */
  gentle: { type: 'spring', stiffness: 200, damping: 26, mass: 1.0 } as const,
  /** Toggle flips, checkmarks — very fast, minimal overshoot */
  micro: { type: 'spring', stiffness: 420, damping: 32, mass: 0.5 } as const,
} satisfies Record<string, Transition>;

// ─── Tap / Press Presets ─────────────────────────────────────────────────────

export const tap = {
  /** Standard button press */
  button: { scale: 0.97 },
  /** Cards and larger interactive surfaces */
  card: { scale: 0.985 },
  /** Icon-only circular buttons */
  icon: { scale: 0.92 },
  /** List rows, feed items, large touch areas */
  subtle: { scale: 0.995 },
} as const;

// ─── Duration Constants ──────────────────────────────────────────────────────

export const duration = {
  fast: 0.15,
  normal: 0.3,
  slow: 0.5,
  stagger: 0.04,
  maxStaggerDelay: 0.24,
} as const;

// ─── Variant Factories ──────────────────────────────────────────────────────

export function fadeUp(delay = 0): Record<string, Variant> {
  return {
    hidden: { opacity: 0, y: 20, scale: 0.96 },
    show: {
      opacity: 1,
      y: 0,
      scale: 1,
      transition: { ...spring.smooth, delay },
    },
  };
}

export function scaleIn(delay = 0): Record<string, Variant> {
  return {
    hidden: { opacity: 0, scale: 0.9 },
    show: {
      opacity: 1,
      scale: 1,
      transition: { ...spring.smooth, delay },
    },
  };
}

export function slideIn(
  direction: 'left' | 'right' | 'up' | 'down' = 'up',
  distance = 24,
  delay = 0,
): Record<string, Variant> {
  const axis = direction === 'left' || direction === 'right' ? 'x' : 'y';
  const sign = direction === 'right' || direction === 'down' ? 1 : -1;

  return {
    hidden: { opacity: 0, [axis]: distance * sign },
    show: {
      opacity: 1,
      [axis]: 0,
      transition: { ...spring.smooth, delay },
    },
    exit: {
      opacity: 0,
      [axis]: distance * sign * -1,
      transition: { ...spring.smooth },
    },
  };
}

export function staggerContainer(
  staggerMs = duration.stagger,
  delayMs = 0.03,
): Record<string, Variant> {
  return {
    hidden: {},
    show: {
      transition: {
        staggerChildren: staggerMs,
        delayChildren: delayMs,
      },
    },
  };
}

// ─── Staggered Item Transition ──────────────────────────────────────────────

export function staggeredItemTransition(index = 0): Transition {
  return {
    ...spring.smooth,
    delay: Math.min(index * duration.stagger, duration.maxStaggerDelay),
  };
}

// ─── Drag Presets ────────────────────────────────────────────────────────────

export const drag = {
  /** Vertical drag to dismiss (sheets, modals) */
  sheetDismiss: {
    elastic: 0.2,
    constraints: { top: 0, bottom: 280 },
    dismissOffset: 120,
    dismissVelocity: 600,
  },
  /** Horizontal drag (carousels, photo gallery) */
  carousel: {
    elastic: 0.1,
    constraints: { left: 0, right: 0 },
    swipeOffset: 42,
  },
} as const;

// ─── Haptic Feedback ─────────────────────────────────────────────────────────

export function triggerHaptic(style: 'light' | 'medium' | 'heavy' = 'light') {
  try {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      const ms = style === 'light' ? 10 : style === 'medium' ? 20 : 40;
      navigator.vibrate(ms);
    }
  } catch {
    // Silently fail — not all environments support vibrate
  }
}

// ─── useMotionPreferences ────────────────────────────────────────────────────
// Wraps useReducedMotion with helpers to eliminate repetitive ternaries.

export function useMotionPreferences() {
  const reduceMotion = useReducedMotion() ?? false;

  return {
    reduceMotion,
    /** Returns the spring or instant transition based on preference */
    spring: (preset: Transition) =>
      reduceMotion ? ({ duration: 0 } as Transition) : preset,
    /** Returns false (skip initial) when reduced motion is on */
    initial: <T,>(value: T) => (reduceMotion ? (false as const) : value),
    /** Returns undefined when reduced motion is on */
    whileTap: <T,>(value: T) => (reduceMotion ? undefined : value),
    /** Returns undefined when reduced motion is on */
    animate: <T,>(value: T) => (reduceMotion ? undefined : value),
  };
}

// ─── Page Transition Variants ────────────────────────────────────────────────

export const pageTransition = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -8 },
  transition: { ...spring.gentle, duration: 0.25 },
} as const;
