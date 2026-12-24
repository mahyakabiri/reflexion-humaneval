import { motion, useScroll, useSpring } from "motion/react";

/**
 * Thin fixed progress bar tied directly to scroll position via a motion
 * value (scaleX on a transform), so it updates every frame without ever
 * causing a React re-render.
 */
export function ScrollProgress() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 280,
    damping: 40,
    mass: 0.3,
  });

  return (
    <div
      className="fixed top-0 left-0 right-0 z-50 h-[3px]"
      style={{ background: "transparent" }}
      aria-hidden="true"
    >
      <motion.div
        className="h-full origin-left"
        style={{ scaleX, background: "var(--c-accent)" }}
      />
    </div>
  );
}
