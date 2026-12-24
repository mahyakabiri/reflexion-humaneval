import { useMemo, useRef, useState } from "react";
import { scaleBand, scaleLinear } from "d3-scale";
import { motion, useInView } from "motion/react";
import { usePrefersReducedMotion } from "../../hooks/usePrefersReducedMotion";
import { ChartFrame, ChartTooltip } from "./ChartFrame";

export interface BarSeries {
  key: string;
  label: string;
  color: string;
  values: number[];
  /** Optional standard deviation per category, drawn as an error whisker. */
  std?: number[];
}

interface GroupedBarChartProps {
  title: string;
  caption: string;
  categories: readonly string[];
  series: BarSeries[];
  unit?: string;
  yDomainMax?: number;
  /** Category to visually emphasise (e.g. the headline "best" result). */
  highlightCategory?: string;
  /** Series key to render in the accent colour inside the highlighted category. */
  highlightSeriesKey?: string;
  /** Per-category fill override. Only used when there is a single series. */
  barColors?: string[];
  /** Accent a single series across every category (for the pinned chart's
   * step-by-step highlight), overriding per-cell `highlightCategory`. */
  emphasizeSeriesKey?: string;
  decimals?: number;
  className?: string;
}

const WIDTH = 640;
const HEIGHT = 400;
const MARGIN = { top: 20, right: 16, bottom: 48, left: 46 };
const INNER_W = WIDTH - MARGIN.left - MARGIN.right;
const INNER_H = HEIGHT - MARGIN.top - MARGIN.bottom;

export function GroupedBarChart({
  title,
  caption,
  categories,
  series,
  unit = "%",
  yDomainMax,
  highlightCategory,
  highlightSeriesKey,
  barColors,
  emphasizeSeriesKey,
  decimals = 1,
  className,
}: GroupedBarChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const inView = useInView(containerRef, { once: true, amount: 0.3 });
  const reducedMotion = usePrefersReducedMotion();
  const revealed = reducedMotion || inView;
  const [hover, setHover] = useState<{ cat: number; s: number } | null>(null);

  const maxValue = useMemo(() => {
    const allValues = series.flatMap((s) =>
      s.values.map((v, i) => v + (s.std?.[i] ?? 0)),
    );
    const max = Math.max(...allValues, 0);
    return yDomainMax ?? Math.ceil((max * 1.15) / 10) * 10;
  }, [series, yDomainMax]);

  const x0 = useMemo(
    () => scaleBand<string>().domain(categories as string[]).range([0, INNER_W]).paddingOuter(0.25).paddingInner(0.35),
    [categories],
  );
  const x1 = useMemo(
    () =>
      scaleBand<string>()
        .domain(series.map((s) => s.key))
        .range([0, x0.bandwidth()])
        .padding(0.18),
    [series, x0],
  );
  const y = useMemo(() => scaleLinear().domain([0, maxValue]).range([INNER_H, 0]), [maxValue]);

  const ticks = y.ticks(4);
  const barDuration = 0.65;
  const barStagger = 0.055;

  const tableRows = categories.flatMap((cat, ci) =>
    series.map((s) => [cat.replace("\n", " "), s.label, `${s.values[ci]?.toFixed(decimals)}${unit}`]),
  );

  return (
    <ChartFrame
      title={title}
      caption={caption}
      tableHeaders={["Category", "Series", "Value"]}
      tableRows={tableRows}
      className={className}
    >
      <div className="mb-2 flex shrink-0 flex-wrap gap-x-4 gap-y-1 font-mono text-[11px]" style={{ color: "var(--c-ink-dim)" }}>
        {series.map((s) => (
          <span key={s.key} className="inline-flex items-center gap-1.5">
            <span
              className="inline-block h-2.5 w-2.5 rounded-sm"
              style={{
                background:
                  s.key === emphasizeSeriesKey || (s.key === highlightSeriesKey && highlightCategory)
                    ? "var(--c-accent)"
                    : s.color,
                opacity: emphasizeSeriesKey && s.key !== emphasizeSeriesKey ? 0.45 : 1,
              }}
            />
            {s.label}
          </span>
        ))}
      </div>
      <div ref={containerRef} className="relative min-h-0 w-full flex-1">
        <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="h-full w-full overflow-visible" role="img" aria-label={`${title}. ${caption}`}>
          <g transform={`translate(${MARGIN.left},${MARGIN.top})`}>
            {/* axes: gridlines + baseline, drawn first and immediately visible */}
            {ticks.map((t) => (
              <g key={t}>
                <line
                  x1={0}
                  x2={INNER_W}
                  y1={y(t)}
                  y2={y(t)}
                  stroke="var(--c-line)"
                  strokeWidth={1}
                  opacity={t === 0 ? 1 : 0.6}
                />
                <text x={-10} y={y(t)} textAnchor="end" dominantBaseline="middle" fontSize={11} fill="var(--c-ink-dim)" fontFamily="var(--font-mono)">
                  {t}
                  {t === ticks[ticks.length - 1] ? unit : ""}
                </text>
              </g>
            ))}

            {/* category labels */}
            {categories.map((cat, ci) => {
              const lines = cat.split("\n");
              const cx = (x0(cat) ?? 0) + x0.bandwidth() / 2;
              return (
                <text
                  key={ci}
                  x={cx}
                  y={INNER_H + 20}
                  textAnchor="middle"
                  fontSize={12}
                  fill="var(--c-ink)"
                  fontFamily="var(--font-sans)"
                  fontWeight={500}
                >
                  {lines.map((line, li) => (
                    <tspan key={li} x={cx} dy={li === 0 ? 0 : 13}>
                      {line}
                    </tspan>
                  ))}
                </text>
              );
            })}

            {/* data: bars, staggered */}
            {categories.map((cat, ci) =>
              series.map((s, si) => {
                const value = s.values[ci] ?? 0;
                const barX = (x0(cat) ?? 0) + (x1(s.key) ?? 0);
                const barW = x1.bandwidth();
                const barH = INNER_H - y(value);
                const isHighlighted = highlightCategory === cat && highlightSeriesKey === s.key;
                const isDimmed = emphasizeSeriesKey
                  ? s.key !== emphasizeSeriesKey
                  : Boolean(highlightCategory) && highlightCategory !== cat;
                const delay = (ci * series.length + si) * barStagger;
                const fill = emphasizeSeriesKey
                  ? s.key === emphasizeSeriesKey
                    ? "var(--c-accent)"
                    : s.color
                  : isHighlighted
                    ? "var(--c-accent)"
                    : series.length === 1 && barColors
                      ? (barColors[ci] ?? s.color)
                      : s.color;

                return (
                  <g key={`${ci}-${si}`}>
                    <motion.rect
                      x={barX}
                      width={barW}
                      initial={reducedMotion ? false : { height: 0, y: INNER_H }}
                      animate={revealed ? { height: barH, y: y(value) } : { height: 0, y: INNER_H }}
                      transition={{ duration: barDuration, delay, ease: "easeOut" }}
                      fill={fill}
                      opacity={isDimmed ? 0.45 : 1}
                      rx={2}
                      tabIndex={0}
                      role="img"
                      aria-label={`${s.label}, ${cat.replace("\n", " ")}: ${value.toFixed(decimals)}${unit}`}
                      className="focus-ring cursor-pointer outline-none"
                      onMouseEnter={() => setHover({ cat: ci, s: si })}
                      onMouseLeave={() => setHover(null)}
                      onFocus={() => setHover({ cat: ci, s: si })}
                      onBlur={() => setHover(null)}
                    />
                    {/* annotations: error whisker + value label, after the bar grows */}
                    {s.std?.[ci] !== undefined && (
                      <motion.g
                        initial={{ opacity: 0 }}
                        animate={{ opacity: revealed ? 1 : 0 }}
                        transition={{ duration: 0.4, delay: delay + barDuration * 0.6 }}
                      >
                        <line
                          x1={barX + barW / 2}
                          x2={barX + barW / 2}
                          y1={y(value - (s.std[ci] ?? 0))}
                          y2={y(value + (s.std[ci] ?? 0))}
                          stroke="var(--c-ink)"
                          strokeWidth={1.5}
                        />
                        <line
                          x1={barX + barW / 2 - 4}
                          x2={barX + barW / 2 + 4}
                          y1={y(value + (s.std[ci] ?? 0))}
                          y2={y(value + (s.std[ci] ?? 0))}
                          stroke="var(--c-ink)"
                          strokeWidth={1.5}
                        />
                        <line
                          x1={barX + barW / 2 - 4}
                          x2={barX + barW / 2 + 4}
                          y1={y(value - (s.std[ci] ?? 0))}
                          y2={y(value - (s.std[ci] ?? 0))}
                          stroke="var(--c-ink)"
                          strokeWidth={1.5}
                        />
                      </motion.g>
                    )}
                    <motion.text
                      x={barX + barW / 2}
                      y={y(value) - 8}
                      textAnchor="middle"
                      fontSize={11}
                      fontFamily="var(--font-mono)"
                      fill="var(--c-ink-dim)"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: revealed ? (isDimmed ? 0.6 : 1) : 0 }}
                      transition={{ duration: 0.4, delay: delay + barDuration * 0.7 }}
                    >
                      {value.toFixed(decimals)}
                    </motion.text>
                    {hover?.cat === ci && hover.s === si && (
                      <ChartTooltip
                        visible
                        x={((barX + barW / 2) / WIDTH) * 100}
                        y={(y(value) / HEIGHT) * 100}
                      >
                        {s.label}: {value.toFixed(decimals)}
                        {unit}
                        {s.std?.[ci] !== undefined ? ` ± ${s.std[ci]!.toFixed(decimals)}` : ""}
                      </ChartTooltip>
                    )}
                  </g>
                );
              }),
            )}
          </g>
        </svg>
      </div>
    </ChartFrame>
  );
}
