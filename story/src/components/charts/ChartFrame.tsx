import type { ReactNode } from "react";

interface ChartFrameProps {
  title: string;
  caption: string;
  tableHeaders: string[];
  tableRows: (string | number)[][];
  /** Reserved aspect ratio (width/height) so the box never shifts layout
   * while the chart draws in. */
  aspect?: number;
  children: ReactNode;
  className?: string;
}

/**
 * Shared wrapper for every chart: a visible caption, the chart itself at a
 * reserved aspect ratio (no layout shift while it animates in), and a
 * visually-hidden data table carrying the same numbers for screen readers
 * and anyone who wants the raw figures instead of the picture.
 */
export function ChartFrame({
  title,
  caption,
  tableHeaders,
  tableRows,
  aspect = 16 / 10,
  children,
  className,
}: ChartFrameProps) {
  return (
    <figure className={className}>
      <div style={{ aspectRatio: aspect }} className="relative flex w-full flex-col">
        {children}
      </div>
      <figcaption className="mt-3 font-mono text-[12px]" style={{ color: "var(--c-ink-dim)" }}>
        {title} — {caption}
      </figcaption>
      <table className="visually-hidden">
        <caption>{title}: data table</caption>
        <thead>
          <tr>
            {tableHeaders.map((h) => (
              <th key={h} scope="col">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {tableRows.map((row, i) => (
            <tr key={i}>
              {row.map((cell, j) => (
                <td key={j}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

interface TooltipProps {
  x: number;
  y: number;
  visible: boolean;
  children: ReactNode;
}

/** Floating tooltip positioned in the chart's percentage-based coordinate
 * space (0-100 on each axis), shown on hover and keyboard focus alike. */
export function ChartTooltip({ x, y, visible, children }: TooltipProps) {
  return (
    <div
      role="status"
      className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-md px-2.5 py-1.5 text-xs font-mono shadow-md transition-opacity duration-150"
      style={{
        left: `${x}%`,
        top: `${y}%`,
        opacity: visible ? 1 : 0,
        background: "var(--c-ink)",
        color: "var(--c-bg)",
        whiteSpace: "nowrap",
      }}
    >
      {children}
    </div>
  );
}
