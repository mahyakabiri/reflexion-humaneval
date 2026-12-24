import type { CSSProperties, ReactNode } from "react";
import { motion, useTransform, type MotionValue } from "motion/react";
import { usePrefersReducedMotion } from "../../hooks/usePrefersReducedMotion";

interface ScrollRevealProps {
  /** A scene's 0→1 progress from `StickySection`. */
  progress: MotionValue<number>;
  /** [enter-start, enter-end] as fractions of the scene's progress — the
   * window over which this piece travels in and fades up. Everything
   * before holds at 0, everything after holds at 1 (no exit fade is
   * needed: once the scene's sticky frame releases, the whole thing
   * scrolls off with the page, which already reads as an exit). */
  range?: [number, number];
  direction?: "up" | "down" | "left" | "right";
  distance?: number;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
}

/**
 * The "text travels into a held frame" primitive: given a scene's scroll
 * progress, fades and slides this block in over `range`, entirely via
 * motion-value-driven `style` (no state, no re-renders per frame).
 */
export function ScrollReveal({
  progress,
  range = [0, 0.4],
  direction = "up",
  distance = 48,
  className,
  style,
  children,
}: ScrollRevealProps) {
  const reducedMotion = usePrefersReducedMotion();
  const [start, end] = range;
  const axis = direction === "left" || direction === "right" ? "x" : "y";
  const sign = direction === "up" || direction === "left" ? 1 : -1;

  const opacity = useTransform(progress, [start, end], [0, 1]);
  const travel = useTransform(progress, [start, end], [sign * distance, 0]);

  if (reducedMotion) {
    return (
      <div className={className} style={style}>
        {children}
      </div>
    );
  }

  return (
    // The opacity motion value is written through a custom property, not
    // the `opacity` style key directly: with this exact combination of
    // motion/react + React 19, a plain-number MotionValue assigned
    // straight to `style.opacity` silently never reaches the DOM (the
    // same value assigned to `scale` or read via `.get()` works
    // correctly, isolating it to that one property's write path) — the
    // `scroll-reveal` class consumes the variable normally instead.
    <motion.div
      className={`scroll-reveal ${className ?? ""}`}
      style={{ ...style, "--rv-opacity": opacity } as CSSProperties}
    >
      <motion.div style={{ [axis]: travel }}>{children}</motion.div>
    </motion.div>
  );
}
