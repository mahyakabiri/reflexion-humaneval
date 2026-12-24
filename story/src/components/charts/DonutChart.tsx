import { useEffect, useRef, useState } from "react";
import { pie, arc, type PieArcDatum } from "d3-shape";
import { animate, useInView, useMotionValue } from "motion/react";
import { usePrefersReducedMotion } from "../../hooks/usePrefersReducedMotion";
import { CountUp } from "../motion/CountUp";
import { ChartFrame, ChartTooltip } from "./ChartFrame";

export interface DonutDatum {
  label: string;
  value: number;
  color: string;
}

interface DonutChartProps {
  title: string;
  caption: string;
  segments: DonutDatum[];
  centerValue: number;
  centerSuffix?: string;
  centerLabel: string;
  decimals?: number;
  className?: string;
}

const SIZE = 300;
const CENTER = SIZE / 2;
const OUTER_R = 128;
const INNER_R = 80;

export function DonutChart({
  title,
  caption,
  segments,
  centerValue,
  centerSuffix = "",
  centerLabel,
  decimals = 1,
  className,
}: DonutChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const inView = useInView(containerRef, { once: true, amount: 0.4 });
  const reducedMotion = usePrefersReducedMotion();
  const sweepValue = useMotionValue(reducedMotion ? 1 : 0);
  const [sweep, setSweep] = useState(reducedMotion ? 1 : 0);
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);

  useEffect(() => {
    if (reducedMotion) {
      setSweep(1);
      return;
    }
    if (!inView) return;
    const unsub = sweepValue.on("change", (v) => setSweep(v));
    const controls = animate(sweepValue, 1, { duration: 1.3, ease: "easeInOut" });
    return () => {
      controls.stop();
      unsub();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inView, reducedMotion]);

  const total = segments.reduce((sum, s) => sum + s.value, 0);
  const pieGen = pie<DonutDatum>()
    .value((d) => d.value)
    .sort(null);
  const arcGen = arc<PieArcDatum<DonutDatum>>().innerRadius(INNER_R).outerRadius(OUTER_R).cornerRadius(2);
  const arcsData = pieGen(segments);
  const sweepAngle = sweep * Math.PI * 2;

  const tableRows = segments.map((s) => [s.label, s.value, `${((s.value / total) * 100).toFixed(decimals)}%`]);

  return (
    <ChartFrame
      title={title}
      caption={caption}
      tableHeaders={["Segment", "Count", "Share"]}
      tableRows={tableRows}
      aspect={1}
      className={className}
    >
      <div ref={containerRef} className="relative min-h-0 w-full flex-1">
        <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="h-full w-full" role="img" aria-label={`${title}. ${caption}`}>
          <g transform={`translate(${CENTER},${CENTER})`}>
            {arcsData.map((d, i) => {
              const clippedEnd = Math.max(d.startAngle, Math.min(d.endAngle, sweepAngle));
              if (clippedEnd <= d.startAngle) return null;
              const path = arcGen({ ...d, endAngle: clippedEnd });
              if (!path) return null;
              const midAngle = (d.startAngle + d.endAngle) / 2 - Math.PI / 2;
              const share = (d.data.value / total) * 100;
              return (
                <path
                  key={i}
                  d={path}
                  fill={d.data.color}
                  tabIndex={0}
                  role="img"
                  aria-label={`${d.data.label}: ${d.data.value} (${share.toFixed(decimals)}%)`}
                  className="focus-ring cursor-pointer outline-none"
                  onMouseEnter={() => setHoverIndex(i)}
                  onMouseLeave={() => setHoverIndex(null)}
                  onFocus={() => setHoverIndex(i)}
                  onBlur={() => setHoverIndex(null)}
                  style={{ transition: "opacity 150ms" }}
                  opacity={hoverIndex === null || hoverIndex === i ? 1 : 0.55}
                  data-mid-angle={midAngle}
                />
              );
            })}
          </g>
        </svg>

        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <CountUp
            value={centerValue}
            suffix={centerSuffix}
            decimals={decimals}
            className="font-display text-4xl font-medium"
          />
          <span className="mt-1 max-w-[9rem] font-mono text-[11px] leading-tight" style={{ color: "var(--c-ink-dim)" }}>
            {centerLabel}
          </span>
        </div>

        {hoverIndex !== null &&
          (() => {
            const d = arcsData[hoverIndex];
            if (!d) return null;
            const midAngle = (d.startAngle + d.endAngle) / 2 - Math.PI / 2;
            const r = (INNER_R + OUTER_R) / 2;
            const px = CENTER + Math.cos(midAngle) * r;
            const py = CENTER + Math.sin(midAngle) * r;
            const share = (d.data.value / total) * 100;
            return (
              <ChartTooltip visible x={(px / SIZE) * 100} y={(py / SIZE) * 100}>
                {d.data.label}: {d.data.value} ({share.toFixed(decimals)}%)
              </ChartTooltip>
            );
          })()}
      </div>

      <div className="mt-3 flex shrink-0 flex-wrap gap-x-4 gap-y-1 font-mono text-[11px]" style={{ color: "var(--c-ink-dim)" }}>
        {segments.map((s) => (
          <span key={s.label} className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: s.color }} />
            {s.label} ({s.value})
          </span>
        ))}
      </div>
    </ChartFrame>
  );
}
