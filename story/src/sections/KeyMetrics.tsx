import { StickySection } from "../components/motion/StickySection";
import { ScrollReveal } from "../components/motion/ScrollReveal";
import { CountUp } from "../components/motion/CountUp";
import { keyMetrics } from "../data/report";

const STAGGER = 0.09;
const WINDOW = 0.32;

export function KeyMetrics() {
  return (
    <StickySection id="key-metrics" scrollSpan={0.8}>
      {(progress) => (
        <div className="mx-auto max-w-5xl px-6">
          <div className="grid grid-cols-1 gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-4">
            {keyMetrics.map((metric, i) => {
              const start = i * STAGGER;
              return (
                <ScrollReveal key={metric.label} progress={progress} range={[start, start + WINDOW]}>
                  <div className="flex flex-col gap-2 border-t pt-5" style={{ borderColor: "var(--c-line)" }}>
                    <CountUp
                      value={metric.value}
                      suffix={metric.suffix}
                      decimals={1}
                      className="font-display text-5xl font-medium tabular-nums"
                      style={"accent" in metric && metric.accent ? { color: "var(--c-accent)" } : undefined}
                    />
                    {"std" in metric && metric.std !== undefined && (
                      <span className="font-mono text-xs" style={{ color: "var(--c-ink-dim)" }}>
                        ± {metric.std} pts (3 seeds)
                      </span>
                    )}
                    <p className="text-sm font-medium" style={{ color: "var(--c-ink)" }}>
                      {metric.label}
                    </p>
                    <p className="font-mono text-xs leading-snug" style={{ color: "var(--c-ink-dim)" }}>
                      {metric.sublabel}
                    </p>
                  </div>
                </ScrollReveal>
              );
            })}
          </div>
        </div>
      )}
    </StickySection>
  );
}
