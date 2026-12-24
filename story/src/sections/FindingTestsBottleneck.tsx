import { StickySection } from "../components/motion/StickySection";
import { ScrollReveal } from "../components/motion/ScrollReveal";
import { DonutChart } from "../components/charts/DonutChart";
import { GroupedBarChart } from "../components/charts/GroupedBarChart";
import { testQuality } from "../data/report";

export function FindingTestsBottleneck() {
  return (
    <StickySection id="finding-tests" scrollSpan={1.1}>
      {(progress) => (
        <div className="mx-auto max-w-6xl px-6">
          <ScrollReveal progress={progress} range={[0, 0.3]} className="mx-auto mb-10 max-w-2xl text-center">
            <p className="mb-3 font-mono text-xs uppercase tracking-widest" style={{ color: "var(--c-accent)" }}>
              Finding 2
            </p>
            <h2 className="font-display text-3xl font-medium leading-tight md:text-4xl">
              In our runs, the evidence points to the tests, not the reflection
            </h2>
            <p className="mt-4 text-base leading-relaxed" style={{ color: "var(--c-ink-dim)" }}>
              Reflexion&rsquo;s only signal is unit tests the model writes for itself. On the 7B
              model, {testQuality.wrong} of {testQuality.total} internal tests across all 164
              problems are wrong — enough to touch {testQuality.problemsWithWrongTest} problems. A
              bigger model in the same family writes clearly better tests.
            </p>
          </ScrollReveal>

          <div className="grid gap-10 md:grid-cols-[0.8fr_1.2fr] md:items-center md:gap-16">
            <ScrollReveal progress={progress} direction="up" distance={24} range={[0.15, 0.5]}>
              <DonutChart
                title="Self-written test quality"
                caption="7B model, temperature 0, 981 internal tests"
                segments={[
                  { label: "Correct", value: testQuality.total - testQuality.wrong, color: "var(--c-good)" },
                  { label: "Wrong", value: testQuality.wrong, color: "var(--c-bad)" },
                ]}
                centerValue={(testQuality.wrong / testQuality.total) * 100}
                centerSuffix="%"
                centerLabel="of internal tests are wrong"
              />
            </ScrollReveal>
            <ScrollReveal progress={progress} direction="up" distance={24} range={[0.25, 0.6]}>
              <GroupedBarChart
                title="Wrong-test rate by model size"
                caption="share of internal tests that fail the reference solution"
                categories={testQuality.sizes}
                series={[
                  {
                    key: "wrong",
                    label: "Wrong internal tests",
                    color: "var(--c-bad)",
                    values: [...testQuality.wrongRateBySize],
                  },
                ]}
                yDomainMax={20}
              />
            </ScrollReveal>
          </div>
        </div>
      )}
    </StickySection>
  );
}
