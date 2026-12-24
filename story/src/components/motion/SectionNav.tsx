import { useEffect, useRef, useState } from "react";
import { usePrefersReducedMotion } from "../../hooks/usePrefersReducedMotion";

export interface NavSection {
  id: string;
  label: string;
}

interface SectionNavProps {
  sections: NavSection[];
}

/**
 * Fixed side navigation that marks the section currently centred in the
 * viewport. Uses one IntersectionObserver with a thin horizontal "trigger
 * band" rather than per-frame scroll math, so it costs nothing between
 * section crossings.
 */
export function SectionNav({ sections }: SectionNavProps) {
  const [activeId, setActiveId] = useState(sections[0]?.id ?? "");
  const observerRef = useRef<IntersectionObserver | null>(null);
  const reducedMotion = usePrefersReducedMotion();

  useEffect(() => {
    const elements = sections
      .map((s) => document.getElementById(s.id))
      .filter((el): el is HTMLElement => el !== null);

    observerRef.current?.disconnect();
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting);
        if (visible.length === 0) return;
        const top = visible.reduce((a, b) =>
          a.boundingClientRect.top < b.boundingClientRect.top ? a : b,
        );
        setActiveId(top.target.id);
      },
      { rootMargin: "-45% 0px -45% 0px", threshold: 0 },
    );

    elements.forEach((el) => observer.observe(el));
    observerRef.current = observer;
    return () => observer.disconnect();
  }, [sections]);

  return (
    <nav
      aria-label="Report sections"
      className="fixed right-3 top-1/2 z-40 hidden -translate-y-1/2 flex-col items-end gap-3 md:flex lg:right-6"
    >
      {sections.map((section) => {
        const isActive = section.id === activeId;
        return (
          <a
            key={section.id}
            href={`#${section.id}`}
            className="focus-ring group flex items-center gap-2"
            aria-current={isActive ? "true" : undefined}
            onClick={(e) => {
              const target = document.getElementById(section.id);
              if (!target) return;
              // Scoped to this one deliberate click, not the global scroll:
              // see the note in index.css on why `scroll-behavior: smooth`
              // isn't set globally any more.
              e.preventDefault();
              target.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "start" });
            }}
          >
            <span
              className="order-2 hidden whitespace-nowrap font-mono text-[11px] uppercase tracking-wide transition-opacity duration-200 2xl:inline"
              style={{
                color: "var(--c-ink-dim)",
                opacity: isActive ? 1 : 0,
              }}
            >
              {section.label}
            </span>
            <span
              className="order-1 block h-[6px] rounded-full transition-all duration-300"
              style={{
                width: isActive ? "22px" : "6px",
                background: isActive ? "var(--c-accent)" : "var(--c-line)",
              }}
            />
          </a>
        );
      })}
    </nav>
  );
}
