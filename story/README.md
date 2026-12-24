# Reflexion on HumanEval — scrolling story

A scroll-driven presentation of the report in `../docs/report/index.html`. Every number is
transcribed from `../docs/data/analysis.json` into `src/data/report.ts`; nothing here is
estimated or invented, and the exploratory/post-hoc caveats from the report are carried
into the copy.

## Run it

```bash
cd story
npm install
npm run dev       # http://localhost:5173
npm run build      # type-checks (tsc -b) and builds to dist/
npm run preview    # serve the production build locally
```

To publish it as the start page of the GitHub Pages site (`docs/`), copy the build into
`docs/` without touching the report, the PDF or the data:

```bash
npm run build && rm -rf ../docs/assets && cp dist/index.html ../docs/index.html && cp -R dist/assets ../docs/assets
```

This is a standalone Vite app, independent of the repository's TypeScript pipeline at the
root (`ts/`, root `package.json`) — it has its own `package.json`, `tsconfig.json` and
`node_modules`, and does not affect `npm run typecheck` at the repo root.

## Structure

- `src/data/report.ts` — all content and numbers, typed, separate from the UI.
- `src/components/motion/` — `Reveal`/`RevealItem` (scroll reveal), `CountUp`, `ScrollProgress`,
  `SectionNav`, `StickyStory` (the pinned chart-with-steps primitive).
- `src/components/charts/` — `GroupedBarChart` and `DonutChart`, built on `d3-scale`/`d3-shape`
  for the geometry and `motion/react` for the animation. Each chart ships a visually-hidden
  `<table>` with the same numbers, for screen readers and anyone who wants the raw figures.
- `src/sections/` — one component per section of the story.

## Design notes

- Only bar and donut charts are used. The report's data is categorical (strategy × model
  size, pass/fail counts) and summary statistics (confidence intervals, McNemar p-values),
  not a time series — a line or area chart would need an invented trend that isn't in the
  data.
- `prefers-reduced-motion: reduce` renders every section, chart and count-up in its final
  state immediately, with no movement.
- The pinned section (`PinnedModelSizes`) reuses a single `GroupedBarChart` instance across
  all four steps; changing its `series` prop as the active step changes animates the same
  mounted bars to new heights instead of remounting the chart.

## Placeholders

None. The template's `[title]`, `[audience]`, `[main takeaway]` and `[design]` fields were
filled from the repository's own report; see `src/data/report.ts` for exactly which JSON
keys each number traces back to.
