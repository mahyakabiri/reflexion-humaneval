import { StickySection } from "../components/motion/StickySection";
import { ScrollReveal } from "../components/motion/ScrollReveal";
import { GroupedBarChart } from "../components/charts/GroupedBarChart";
import { regressions } from "../data/report";

export function FindingRegressions() {
  return (
    <StickySection id="finding-regressions" scrollSpan={0.9}>
      {(progress) => (
        <div className="mx-auto max-w-5xl px-6">
          <div className="grid gap-10 md:grid-cols-[1.1fr_0.9fr] md:items-center md:gap-16">
            <ScrollReveal progress={progress} direction="up" range={[0.1, 0.55]}>
              <GroupedBarChart
                title="What happens when a correct answer meets a wrong test"
                caption={`7B model, temperature 0 · ${regressions.rate.toFixed(1)}% regression rate`}
                categories={["Correct first attempt,\nwrong test", "Rewritten into\nwrong code"]}
                series={[
                  {
                    key: "count",
                    label: "Problems",
                    color: "var(--c-series-a)",
                    values: [regressions.correctFirstAttemptsWithWrongTest, regressions.rewrittenIntoWrongCode],
                  },
                ]}
                barColors={["var(--c-series-a)", "var(--c-bad)"]}
                unit=""
                decimals={0}
                yDomainMax={220}
              />
            </ScrollReveal>
            <ScrollReveal progress={progress} direction="left" range={[0, 0.4]}>
              <p className="mb-3 font-mono text-xs uppercase tracking-widest" style={{ color: "var(--c-accent)" }}>
                Finding 3
              </p>
              <h2 className="font-display text-3xl font-medium leading-tight md:text-4xl">
                A wrong test can turn right code wrong
              </h2>
              <p className="mt-4 text-base leading-relaxed" style={{ color: "var(--c-ink-dim)" }}>
                In {regressions.correctFirstAttemptsWithWrongTest} cases, the model&rsquo;s first
                attempt was already correct but met one of its own wrong tests. The loop
                usually survives at the cost of extra trials — but in{" "}
                {regressions.rewrittenIntoWrongCode} of those cases ({regressions.rate.toFixed(1)}
                %), the agent &ldquo;fixed&rdquo; working code into broken code chasing a test
                that was wrong in the first place.
              </p>
              <p className="mt-4 text-base leading-relaxed" style={{ color: "var(--c-ink-dim)" }}>
                Averaged over the sampled runs, these regressions roughly cancel out the problems
                Reflexion actually fixes — which is consistent with the loop matching the baseline
                instead of beating it.
              </p>
            </ScrollReveal>
          </div>
        </div>
      )}
    </StickySection>
  );
}
