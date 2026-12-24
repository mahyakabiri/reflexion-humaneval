import { StickySection } from "../components/motion/StickySection";
import { ScrollReveal } from "../components/motion/ScrollReveal";
import { GroupedBarChart } from "../components/charts/GroupedBarChart";
import { strategyComparison } from "../data/report";

export function FindingMatchNotBeat() {
  return (
    <StickySection id="finding-match" scrollSpan={0.9}>
      {(progress) => (
        <div className="mx-auto max-w-5xl px-6">
          <div className="grid gap-10 md:grid-cols-[0.9fr_1.1fr] md:items-center md:gap-16">
            <ScrollReveal progress={progress} direction="right" range={[0, 0.4]} className="order-2 md:order-1">
              <p className="mb-3 font-mono text-xs uppercase tracking-widest" style={{ color: "var(--c-accent)" }}>
                Finding 1
              </p>
              <h2 className="font-display text-3xl font-medium leading-tight md:text-4xl">
                With our models, Reflexion matches the baseline — it doesn&rsquo;t beat it
              </h2>
              <p className="mt-4 text-base leading-relaxed" style={{ color: "var(--c-ink-dim)" }}>
                Returning the Reflexion loop&rsquo;s last attempt scores the same as a single LLM
                call once results are averaged over three sampled runs: 88.2% either way. Greedy
                decoding alone looks 2.4 points better, but that gap is not statistically
                significant and vanished on average. Returning the{" "}
                <strong style={{ color: "var(--c-ink)" }}>best-scoring</strong> attempt instead of
                the last one, however, stayed ahead in every run.
              </p>
              <p className="mt-4 font-mono text-xs leading-relaxed" style={{ color: "var(--c-ink-dim)" }}>
                {strategyComparison.note}
              </p>
            </ScrollReveal>
            <ScrollReveal progress={progress} direction="left" range={[0.1, 0.55]} className="order-1 md:order-2">
              <GroupedBarChart
                title="pass@1 by strategy"
                caption="all 164 HumanEval problems, qwen2.5-coder:7b"
                categories={strategyComparison.categories}
                series={[
                  {
                    key: "t0",
                    label: strategyComparison.series[0]!.label,
                    color: "var(--c-series-a)",
                    values: [...strategyComparison.series[0]!.values],
                  },
                  {
                    key: "t02",
                    label: strategyComparison.series[1]!.label,
                    color: "var(--c-series-b)",
                    values: [...strategyComparison.series[1]!.values],
                    std: [...(strategyComparison.series[1]!.std ?? [])],
                  },
                ]}
                yDomainMax={100}
                highlightCategory="Reflexion\n(return best)"
                highlightSeriesKey="t02"
              />
            </ScrollReveal>
          </div>
        </div>
      )}
    </StickySection>
  );
}
