import { useRef, type ReactNode } from "react";
import { useMotionValue, useScroll, type MotionValue } from "motion/react";
import { usePrefersReducedMotion } from "../../hooks/usePrefersReducedMotion";

interface StickySectionProps {
  id: string;
  /** Extra scroll distance given to the scene, as a multiple of the
   * viewport height, on top of the one viewport the pinned frame itself
   * occupies. 0.9-1.3 reads well for a single text+chart scene. */
  scrollSpan?: number;
  className?: string;
  /** Receives this scene's own 0→1 scroll progress as a motion value —
   * read it with `useTransform`, never with `useMotionValueEvent` +
   * `setState` (that would turn a scroll gesture into a React re-render
   * on every frame). */
  children: (progress: MotionValue<number>) => ReactNode;
}

/**
 * Holds the viewport still on one "scene" while its content travels
 * across the frame, instead of the page visibly scrolling past static
 * content. The section reserves `1 + scrollSpan` viewport-heights of
 * ordinary document scroll; a `position: sticky` frame pins to the top
 * for that whole span, and `progress` tracks how far through it the
 * reader is, for the caller to drive its own entrance/exit transforms.
 *
 * This is pure CSS position + scroll-linked motion values — the native
 * scrollbar and scroll physics are untouched, nothing calls
 * `scrollTo`/`preventDefault`.
 */
export function StickySection({ id, scrollSpan = 1.1, className, children }: StickySectionProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const reducedMotion = usePrefersReducedMotion();
  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start start", "end end"],
  });

  if (reducedMotion) {
    // No pinning, no travel: every scene just renders its settled state
    // in normal document flow.
    return (
      <section id={id} className={className}>
        <StaticProgress>{children}</StaticProgress>
      </section>
    );
  }

  return (
    <section
      id={id}
      ref={containerRef}
      className={className}
      style={{ height: `${(1 + scrollSpan) * 100}vh` }}
    >
      <div className="sticky top-0 flex h-screen items-center overflow-hidden">
        <div className="w-full">{children(scrollYProgress)}</div>
      </div>
    </section>
  );
}

/** Reduced-motion fallback: hands children a constant "fully arrived"
 * motion value so the same render function can be reused unchanged. */
function StaticProgress({ children }: { children: (progress: MotionValue<number>) => ReactNode }) {
  const constant = useMotionValue(1);
  return <div className="py-20">{children(constant)}</div>;
}
