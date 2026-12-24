import { useEffect, useRef, useState, type ReactNode } from "react";

export interface StickyStep {
  content: ReactNode;
}

interface StickyStoryProps {
  steps: StickyStep[];
  /** Renders the pinned visual for the currently active step index. */
  renderPinned: (activeIndex: number) => ReactNode;
  className?: string;
}

/**
 * A pinned chart with text steps scrolling past it. The chart pane stays
 * sticky (desktop) while each step's text block crosses a trigger band at
 * the viewport's centre; crossing that band updates `activeIndex`, which
 * the caller uses to re-render the same chart in a new state (filter,
 * highlight, zoom) rather than remounting it.
 *
 * On narrow viewports the pinned pane is simplified: it unsticks and sits
 * above each step instead, so the interaction degrades to an ordinary
 * scrolling read rather than a cramped sticky box.
 */
export function StickyStory({ steps, renderPinned, className }: StickyStoryProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const stepRefs = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const idx = Number((entry.target as HTMLElement).dataset.stepIndex);
          if (!Number.isNaN(idx)) setActiveIndex(idx);
        });
      },
      { rootMargin: "-40% 0px -40% 0px", threshold: 0 },
    );

    stepRefs.current.forEach((el) => el && observer.observe(el));
    return () => observer.disconnect();
  }, [steps.length]);

  return (
    <div className={className}>
      <div className="grid gap-8 md:grid-cols-2 md:gap-12">
        <div className="order-1 flex items-center md:sticky md:top-0 md:h-screen">
          <div className="w-full py-10 md:py-0">{renderPinned(activeIndex)}</div>
        </div>
        <div className="order-2 flex flex-col">
          {steps.map((step, i) => (
            <div
              key={i}
              ref={(el) => {
                stepRefs.current[i] = el;
              }}
              data-step-index={i}
              className="flex min-h-[55vh] items-center py-10 md:min-h-screen"
            >
              <div
                className="rounded-2xl border bg-[var(--c-bg-raised)] p-6 transition-opacity duration-300 md:border-0 md:bg-transparent md:p-0"
                style={{
                  borderColor: "var(--c-line)",
                  opacity: i === activeIndex ? 1 : 0.55,
                }}
              >
                {step.content}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
