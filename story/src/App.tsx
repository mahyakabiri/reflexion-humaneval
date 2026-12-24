import { ScrollProgress } from "./components/motion/ScrollProgress";
import { SectionNav, type NavSection } from "./components/motion/SectionNav";
import { Hero } from "./sections/Hero";
import { KeyMetrics } from "./sections/KeyMetrics";
import { FindingMatchNotBeat } from "./sections/FindingMatchNotBeat";
import { FindingTestsBottleneck } from "./sections/FindingTestsBottleneck";
import { FindingRegressions } from "./sections/FindingRegressions";
import { FindingCost } from "./sections/FindingCost";
import { PinnedModelSizes } from "./sections/PinnedModelSizes";
import { Conclusion } from "./sections/Conclusion";
import { meta } from "./data/report";

const NAV_SECTIONS: NavSection[] = [
  { id: "hero", label: "Start" },
  { id: "key-metrics", label: "Headline numbers" },
  { id: "finding-match", label: "Matches, doesn't beat" },
  { id: "finding-tests", label: "The tests bottleneck" },
  { id: "finding-regressions", label: "Regressions" },
  { id: "finding-cost", label: "Cost" },
  { id: "pinned-sizes", label: "Across model sizes" },
  { id: "conclusion", label: "Conclusion" },
];

export default function App() {
  return (
    <div lang={meta.lang} dir={meta.direction}>
      <ScrollProgress />
      <SectionNav sections={NAV_SECTIONS} />
      <main>
        <Hero />
        <KeyMetrics />
        <FindingMatchNotBeat />
        <FindingTestsBottleneck />
        <FindingRegressions />
        <FindingCost />
        <PinnedModelSizes />
        <Conclusion />
      </main>
    </div>
  );
}
