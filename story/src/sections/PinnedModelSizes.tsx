import { StickyStory } from "../components/motion/StickyStory";
import { GroupedBarChart } from "../components/charts/GroupedBarChart";
import { modelSizeComparison as m } from "../data/report";

const ZEROS = [0, 0, 0];

const STEP_COPY = [
  {
    kicker: "Step 1 of 4",
    title: "A single LLM call already solves most of HumanEval",
    body: "At 3B, 7B and 14B, one unaided call to qwen2.5-coder scores 84.8%, 88.4% and 92.1% pass@1. That is the bar Reflexion has to clear.",
  },
  {
    kicker: "Step 2 of 4",
    title: "Add Reflexion, return its last attempt",
    body: "Letting the model reflect on failures and retry barely moves the needle: up at 7B, down at 3B, flat at 14B — and none of these single-run differences are statistically significant.",
  },
  {
    kicker: "Step 3 of 4",
    title: "Instead, return the best-scoring attempt",
    body: "Score every attempt against its own internal tests and keep the best one, rather than whichever came last. The bars move again — this time in the same direction at all three sizes.",
  },
  {
    kicker: "Step 4 of 4",
    title: "The best attempt is ahead at every size tested",
    body: "+1.8, +4.3 and +1.8 points over the baseline at 3B, 7B and 14B; only the 7B difference is significant (p = 0.039). It is the only variant in this report that was never behind — though it is also the one tested with the fewest independent runs.",
  },
];

function seriesForStep(step: number) {
  const showLast = step >= 1;
  const showBest = step >= 2;
  const emphasizeBest = step >= 3;

  return {
    series: [
      { key: "baseline", label: "Baseline", color: "var(--c-series-a)", values: [...m.baseline] },
      { key: "last", label: "Reflexion, return last", color: "var(--c-ink-dim)", values: showLast ? [...m.last] : ZEROS },
      { key: "best", label: "Reflexion, return best", color: "var(--c-ink)", values: showBest ? [...m.best] : ZEROS },
    ],
    emphasizeSeriesKey: emphasizeBest ? "best" : undefined,
  };
}

export function PinnedModelSizes() {
  return (
    <section id="pinned-sizes" className="mx-auto max-w-6xl px-6 py-20 md:py-28">
      <StickyStory
        steps={STEP_COPY.map((copy) => ({
          content: (
            <div>
              <p className="mb-3 font-mono text-xs uppercase tracking-widest" style={{ color: "var(--c-accent)" }}>
                {copy.kicker}
              </p>
              <h3 className="font-display text-2xl font-medium leading-tight md:text-3xl">{copy.title}</h3>
              <p className="mt-3 text-base leading-relaxed" style={{ color: "var(--c-ink-dim)" }}>
                {copy.body}
              </p>
            </div>
          ),
        }))}
        renderPinned={(activeIndex) => {
          const { series, emphasizeSeriesKey } = seriesForStep(activeIndex);
          return (
            <GroupedBarChart
              title="pass@1 by model size and strategy"
              caption="temperature 0, one run per configuration"
              categories={m.sizes}
              series={series}
              yDomainMax={100}
              emphasizeSeriesKey={emphasizeSeriesKey}
            />
          );
        }}
      />
    </section>
  );
}
