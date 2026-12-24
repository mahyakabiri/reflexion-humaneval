import { Reveal, RevealItem } from "../components/motion/Reveal";
import { StickySection } from "../components/motion/StickySection";
import { ScrollReveal } from "../components/motion/ScrollReveal";
import { CountUp } from "../components/motion/CountUp";
import { GroupedBarChart } from "../components/charts/GroupedBarChart";
import { cost } from "../data/report";

export function FindingCost() {
  return (
    <StickySection id="finding-cost" scrollSpan={0.9}>
      {(progress) => (
        <div className="mx-auto max-w-5xl px-6">
          <div className="grid gap-10 md:grid-cols-[0.9fr_1.1fr] md:items-center md:gap-16">
            <ScrollReveal progress={progress} direction="right" range={[0, 0.4]} className="order-2 md:order-1">
              <p className="mb-3 font-mono text-xs uppercase tracking-widest" style={{ color: "var(--c-accent)" }}>
                Finding 4
              </p>
              <h2 className="font-display text-3xl font-medium leading-tight md:text-4xl">
                The loop costs several times more than it returns
              </h2>
              <p className="mt-4 text-base leading-relaxed" style={{ color: "var(--c-ink-dim)" }}>
                Reflexion calls the model {cost.llmCalls.reflexion} times across HumanEval
                against {cost.llmCalls.baseline} for the baseline — one call per problem. A full
                pass took {cost.minutes.reflexion} minutes instead of {cost.minutes.baseline} on
                the same laptop GPU.
              </p>
              <Reveal stagger className="mt-6 flex gap-8">
                <RevealItem>
                  <CountUp value={cost.tokensRatio} decimals={1} suffix="×" className="font-display text-3xl font-medium" />
                  <p className="mt-1 font-mono text-[11px]" style={{ color: "var(--c-ink-dim)" }}>
                    tokens read &amp; written
                  </p>
                </RevealItem>
                <RevealItem>
                  <CountUp value={cost.timeRatio} decimals={1} suffix="×" className="font-display text-3xl font-medium" />
                  <p className="mt-1 font-mono text-[11px]" style={{ color: "var(--c-ink-dim)" }}>
                    wall-clock time
                  </p>
                </RevealItem>
              </Reveal>
            </ScrollReveal>
            <ScrollReveal progress={progress} direction="left" range={[0.1, 0.55]} className="order-1 md:order-2">
              <GroupedBarChart
                title="LLM calls per full pass over HumanEval"
                caption="164 problems, 7B model, temperature 0"
                categories={["Baseline", "Reflexion"]}
                series={[
                  {
                    key: "calls",
                    label: "LLM calls",
                    color: "var(--c-series-a)",
                    values: [cost.llmCalls.baseline, cost.llmCalls.reflexion],
                  },
                ]}
                barColors={["var(--c-series-a)", "var(--c-ink)"]}
                unit=""
                decimals={0}
                yDomainMax={650}
              />
            </ScrollReveal>
          </div>
        </div>
      )}
    </StickySection>
  );
}
