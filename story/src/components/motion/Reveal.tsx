import type { CSSProperties, ReactNode } from "react";
import { motion, type Variants } from "motion/react";
import { usePrefersReducedMotion } from "../../hooks/usePrefersReducedMotion";

type Direction = "up" | "down" | "left" | "right" | "none";

interface RevealProps {
  children: ReactNode;
  /** Stagger this element's own children instead of animating as one block. */
  stagger?: boolean;
  direction?: Direction;
  /** Pixels of travel for the entrance. 24-40px per the brief. */
  distance?: number;
  duration?: number;
  delay?: number;
  className?: string;
  style?: CSSProperties;
}

const offsetFor = (direction: Direction, distance: number) => {
  switch (direction) {
    case "up":
      return { y: distance };
    case "down":
      return { y: -distance };
    case "left":
      return { x: distance };
    case "right":
      return { x: -distance };
    case "none":
      return {};
  }
};

/**
 * Reveal-on-scroll primitive. Triggers once, at ~30% visible, and respects
 * prefers-reduced-motion by rendering the final state with no movement at
 * all (not merely "animate instantly" — the brief asks for no motion).
 * When `stagger` is set, direct children should each be wrapped in a
 * `<RevealItem>` (see below) and will be staggered by ~0.08s.
 */
export function Reveal({
  children,
  stagger = false,
  direction = "up",
  distance = 32,
  duration = 0.65,
  delay = 0,
  className,
  style,
}: RevealProps) {
  const reducedMotion = usePrefersReducedMotion();

  if (reducedMotion) {
    return (
      <div className={className} style={style}>
        {children}
      </div>
    );
  }

  const offset = offsetFor(direction, distance);

  const container: Variants = stagger
    ? {
        hidden: {},
        visible: {
          transition: { staggerChildren: 0.08, delayChildren: delay },
        },
      }
    : {
        hidden: { opacity: 0, ...offset },
        visible: {
          opacity: 1,
          x: 0,
          y: 0,
          transition: { duration, ease: "easeOut", delay },
        },
      };

  return (
    <motion.div
      className={className}
      style={style}
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, amount: 0.3 }}
      variants={container}
    >
      {children}
    </motion.div>
  );
}

interface RevealItemProps {
  children: ReactNode;
  direction?: Direction;
  distance?: number;
  duration?: number;
  className?: string;
}

/** A single staggered child of a `<Reveal stagger>` parent. */
export function RevealItem({
  children,
  direction = "up",
  distance = 28,
  duration = 0.6,
  className,
}: RevealItemProps) {
  const reducedMotion = usePrefersReducedMotion();

  if (reducedMotion) {
    return <div className={className}>{children}</div>;
  }

  const offset = offsetFor(direction, distance);
  const variants: Variants = {
    hidden: { opacity: 0, ...offset },
    visible: { opacity: 1, x: 0, y: 0, transition: { duration, ease: "easeOut" } },
  };

  return (
    <motion.div className={className} variants={variants}>
      {children}
    </motion.div>
  );
}
