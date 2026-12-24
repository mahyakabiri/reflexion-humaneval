/**
 * Post-hoc analysis of the report runs, and the report's figures.
 *
 *   npm run analysis
 *
 * Reads the finished runs in results/, and:
 *   1. pass@1 per run, mean ± std over the temperature-0.2 seeds;
 *   2. "return best attempt" computed from the traces of the reflexion runs
 *      (every trial's code is saved; which attempt is returned does not change
 *      the trajectory), scored on the hidden tests;
 *   3. paired comparisons (exact McNemar, 95% paired bootstrap CI);
 *   4. quality of the self-generated internal tests: each internal test is run
 *      against the reference solution, split by source (docstring example or
 *      LLM-written), and related to problems that Reflexion broke;
 *   5. overlap of the docstring examples with the hidden tests.
 * Writes docs/data/analysis.json and regenerates the figures inside
 * docs/report/index.html (between <!-- FIGURE:name START/END --> markers).
 *
 * This uses the hidden tests and the reference solution, so it is analysis
 * AFTER the experiments, never part of the Reflexion loop.
 */
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { loadHumanEval, type HumanEvalProblem } from "../data/humaneval.ts";
import { meanStd } from "../eval/metrics.ts";
import { bootstrapDiffCI, mcnemarExact, pairByTask } from "../eval/paired.ts";
import { evaluateHumanEval, runAssertions } from "../exec/pythonExecutor.ts";
import type { ProblemRecord } from "../experiment/results.ts";
import type { ReflexionTrace } from "../reflexion/loop.ts";
import { docstringTests, floatTolerance } from "../reflexion/testGen.ts";

const MODEL = "qwen2.5-coder-7b";
const SEEDS = [0, 1, 2];
const RUNS = {
  t0: { baseline: `baseline_${MODEL}_seed0_full`, last: `reflexion_${MODEL}_seed0_full`, bestRun: `reflexion-best_${MODEL}_seed0_best` },
  t02: SEEDS.map((s) => ({ seed: s, baseline: `baseline_${MODEL}_seed${s}_t0.2`, last: `reflexion_${MODEL}_seed${s}_t0.2` })),
};

type Outcomes = Map<string, boolean>;

async function loadRun(run: string): Promise<ProblemRecord[]> {
  const file = join("results", run, "results.jsonl");
  if (!existsSync(file)) throw new Error(`Missing ${file}. Run the experiments in README.md first.`);
  return (await readFile(file, "utf8"))
    .split("\n")
    .filter((l) => l.trim() !== "")
    .map((l) => JSON.parse(l) as ProblemRecord);
}

const outcomes = (rows: ProblemRecord[]): Outcomes => new Map(rows.map((r) => [r.task_id, r.passed]));
const pass1 = (o: Outcomes) => [...o.values()].filter(Boolean).length / o.size;

/** Runs fn over items with a small concurrency limit. */
async function pool<T, R>(items: T[], limit: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: limit }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]!);
      }
    }),
  );
  return out;
}

/** Hidden-test outcome if the best-scoring trial were returned instead of the last. */
async function bestFromTraces(rows: ProblemRecord[], problems: Map<string, HumanEvalProblem>): Promise<Outcomes> {
  const res = await pool(rows, 4, async (r) => {
    const t = r.trace as ReflexionTrace;
    if (t.best_trial === t.trials.length) return [r.task_id, r.passed] as const;
    const run = await evaluateHumanEval(problems.get(r.task_id)!, t.trials[t.best_trial - 1]!.code, { timeoutMs: 10_000 });
    return [r.task_id, run.status === "passed"] as const;
  });
  return new Map(res);
}

function compare(a: Outcomes, b: Outcomes) {
  const ra = [...a].map(([task_id, passed]) => ({ task_id, passed }));
  const rb = [...b].map(([task_id, passed]) => ({ task_id, passed }));
  const { taskIds, pairs } = pairByTask(ra, rb);
  const onlyA = taskIds.filter((_, i) => pairs[i]!.a && !pairs[i]!.b);
  const onlyB = taskIds.filter((_, i) => !pairs[i]!.a && pairs[i]!.b);
  const ci = bootstrapDiffCI(pairs, 10_000, 0);
  return {
    diff_pts: +(ci.diff * 100).toFixed(2),
    ci_pts: [+(ci.lo * 100).toFixed(2), +(ci.hi * 100).toFixed(2)],
    mcnemar_p: +mcnemarExact(onlyA.length, onlyB.length).p.toFixed(4),
    only_a: onlyA,
    only_b: onlyB,
  };
}

/** Internal tests of one reflexion run, checked against the reference solution. */
async function testQuality(rows: ProblemRecord[], problems: Map<string, HumanEvalProblem>, baseline: Outcomes) {
  const perProblem = await pool(rows, 4, async (r) => {
    const p = problems.get(r.task_id)!;
    const tests = (r.trace as ReflexionTrace).internal_tests;
    const fromDoc = new Set(docstringTests(p).map(floatTolerance));
    const run = await runAssertions(p, p.canonical_solution, tests);
    const wrong = run.results.filter((x) => !x.passed).map((x) => x.test);
    return {
      task_id: r.task_id,
      total: tests.length,
      docstring: tests.filter((t) => fromDoc.has(t)).length,
      wrong,
      wrongDocstring: wrong.filter((t) => fromDoc.has(t)).length,
      baselinePassed: baseline.get(r.task_id)!,
      lastPassed: r.passed,
    };
  });
  const sum = (f: (x: (typeof perProblem)[number]) => number) => perProblem.reduce((a, x) => a + f(x), 0);
  const withWrong = perProblem.filter((x) => x.wrong.length > 0);
  // Problems the first attempt (= baseline code) solved, split by whether a wrong test was present.
  const solvedFirst = perProblem.filter((x) => x.baselinePassed);
  const broken = (xs: typeof perProblem) => xs.filter((x) => !x.lastPassed).map((x) => x.task_id);
  const solvedWithWrong = solvedFirst.filter((x) => x.wrong.length > 0);
  const solvedClean = solvedFirst.filter((x) => x.wrong.length === 0);
  return {
    tests: sum((x) => x.total),
    wrong: sum((x) => x.wrong.length),
    docstring_tests: sum((x) => x.docstring),
    docstring_wrong: sum((x) => x.wrongDocstring),
    llm_tests: sum((x) => x.total - x.docstring),
    llm_wrong: sum((x) => x.wrong.length - x.wrongDocstring),
    problems_with_wrong_test: withWrong.length,
    baseline_solved: solvedFirst.length,
    baseline_solved_with_wrong_test: solvedWithWrong.length,
    broken_among_those: broken(solvedWithWrong),
    baseline_solved_clean_tests: solvedClean.length,
    broken_among_clean: broken(solvedClean),
  };
}

/** Docstring examples that also appear (same call) in the hidden tests. */
function docstringOverlap(problems: HumanEvalProblem[]) {
  let total = 0;
  let inHidden = 0;
  let problemsWithDoc = 0;
  const norm = (s: string) => s.replace(/\s+/g, "");
  for (const p of problems) {
    const tests = docstringTests(p);
    if (tests.length > 0) problemsWithDoc++;
    const hidden = norm(p.test);
    for (const t of tests) {
      total++;
      const call = norm(t.slice("assert ".length).split(" == ")[0]!).replace(new RegExp(`^${p.entry_point}\\(`), "candidate(");
      if (hidden.includes(call)) inHidden++;
    }
  }
  return { problems_with_docstring_tests: problemsWithDoc, docstring_tests: total, also_in_hidden_tests: inHidden };
}

// ---------------------------------------------------------------------------

const problemList = await loadHumanEval();
const problems = new Map(problemList.map((p) => [p.task_id, p]));

const t0 = {
  baseline: outcomes(await loadRun(RUNS.t0.baseline)),
  last: outcomes(await loadRun(RUNS.t0.last)),
  bestRun: outcomes(await loadRun(RUNS.t0.bestRun)),
};
const t0LastRows = await loadRun(RUNS.t0.last);
const t0BestTrace = await bestFromTraces(t0LastRows, problems);
const t0BestMatches = [...t0BestTrace].filter(([k, v]) => t0.bestRun.get(k) === v).length;

const t02: { seed: number; baseline: Outcomes; last: Outcomes; best: Outcomes; lastRows: ProblemRecord[] }[] = [];
for (const r of RUNS.t02) {
  const lastRows = await loadRun(r.last);
  const baseline = outcomes(await loadRun(r.baseline));
  const last = outcomes(lastRows);
  const best = await bestFromTraces(lastRows, problems);
  t02.push({ seed: r.seed, baseline, last, best, lastRows });
}

const quality = {
  t0: await testQuality(t0LastRows, problems, t0.baseline),
  t02: await Promise.all(t02.map((s) => testQuality(s.lastRows, problems, s.baseline))),
};

// Extra greedy runs (temperature 0, seed 0): other model sizes and the
// "tests may be wrong" reflection ablation. Each is analysed like the main run.
const RUNS_EXTRA = {
  model_3b: { baseline: "baseline_qwen2.5-coder-3b_seed0_full", last: "reflexion_qwen2.5-coder-3b_seed0_full" },
  model_14b: { baseline: "baseline_qwen2.5-coder-14b_seed0_full", last: "reflexion_qwen2.5-coder-14b_seed0_full" },
  tmbw_7b: {
    baseline: RUNS.t0.baseline,
    last: "reflexion-tmbw_qwen2.5-coder-7b_seed0_full",
    reference: RUNS.t0.last, // the same model with the paper's reflection prompt
  },
};
async function extraRun(runs: { baseline: string; last: string; reference?: string }) {
  if (!existsSync(join("results", runs.last, "results.jsonl")) || !existsSync(join("results", runs.baseline, "results.jsonl"))) return undefined;
  const rows = await loadRun(runs.last);
  if (rows.length < 164) return { runs, incomplete: `${rows.length}/164 problems` };
  const baseline = outcomes(await loadRun(runs.baseline));
  const last = outcomes(rows);
  // A problem whose solve failed (e.g. the model looped) has no trace: it counts as failed in every variant.
  const withTrace = rows.filter((r) => r.trace !== undefined);
  const best = await bestFromTraces(withTrace, problems);
  for (const r of rows) if (r.trace === undefined) best.set(r.task_id, r.passed);
  const baseCode = new Map((await loadRun(runs.baseline)).map((r) => [r.task_id, r.code.trim()]));
  const reference = runs.reference ? outcomes(await loadRun(runs.reference)) : undefined;
  return {
    runs,
    pass_at_1: { baseline: pass1(baseline), last: pass1(last), best_from_traces: pass1(best) },
    last_vs_baseline: compare(baseline, last),
    best_vs_baseline: compare(baseline, best),
    best_vs_last: compare(last, best),
    ...(reference && { last_vs_reference: compare(reference, last) }),
    solve_errors: rows.filter((r) => r.solve_error).map((r) => ({ task_id: r.task_id, error: r.solve_error!.slice(0, 160) })),
    trial1_equals_baseline: withTrace.filter((r) => (r.trace as ReflexionTrace).trials[0]!.code.trim() === baseCode.get(r.task_id)).length,
    internal_tests: await testQuality(withTrace, problems, baseline),
    internal_test_signal: internalSignal(withTrace, baseline),
    reflections_questioning_a_test: reflectionsQuestioningTests([withTrace]),
  };
}

const ms = (xs: number[]) => {
  const { mean, std } = meanStd(xs);
  return { mean: +(mean * 100).toFixed(2), std: +(std * 100).toFixed(2) };
};

const analysis = {
  generated_by: "npm run analysis",
  t0: {
    pass_at_1: { baseline: pass1(t0.baseline), last: pass1(t0.last), best: pass1(t0.bestRun) },
    best_trace_matches_real_run: `${t0BestMatches}/${t0BestTrace.size}`,
    last_vs_baseline: compare(t0.baseline, t0.last),
    best_vs_baseline: compare(t0.baseline, t0.bestRun),
    best_vs_last: compare(t0.last, t0.bestRun),
  },
  t02: {
    per_seed: t02.map((s) => ({
      seed: s.seed,
      pass_at_1: { baseline: pass1(s.baseline), last: pass1(s.last), best_from_traces: pass1(s.best) },
      last_vs_baseline: compare(s.baseline, s.last),
      best_vs_baseline: compare(s.baseline, s.best),
    })),
    mean_std_pct: {
      baseline: ms(t02.map((s) => pass1(s.baseline))),
      last: ms(t02.map((s) => pass1(s.last))),
      best_from_traces: ms(t02.map((s) => pass1(s.best))),
    },
  },
  internal_tests: quality,
  regressions_given_wrong_test: (() => {
    const runs = [quality.t0, ...quality.t02];
    const broken = runs.reduce((a, q) => a + q.broken_among_those.length, 0);
    const exposed = runs.reduce((a, q) => a + q.baseline_solved_with_wrong_test, 0);
    return { broken, correct_first_attempts_with_wrong_test: exposed, rate: +(broken / exposed).toFixed(4) };
  })(),
  docstring_overlap: docstringOverlap(problemList),
  model_3b: await extraRun(RUNS_EXTRA.model_3b),
  model_14b: await extraRun(RUNS_EXTRA.model_14b),
  tmbw_7b: await extraRun(RUNS_EXTRA.tmbw_7b),
  process: await processStats(),
};

/** Trial counts, cost, and determinism checks, from the saved runs. */
async function processStats() {
  const summary = async (run: string) => JSON.parse(await readFile(join("results", run, "summary.json"), "utf8")) as {
    llm_calls: number; prompt_tokens: number; completion_tokens: number; total_solve_ms: number;
  };
  const trials = (rows: ProblemRecord[]) => rows.map((r) => (r.trace as ReflexionTrace).trials.length);
  const trialStats = (rows: ProblemRecord[]) => {
    const t = trials(rows);
    return { mean_trials: +(t.reduce((a, b) => a + b, 0) / t.length).toFixed(3), stopped_after_trial_1: t.filter((x) => x === 1).length, problems: t.length };
  };
  const codeMap = async (run: string) => new Map((await loadRun(run)).map((r) => [r.task_id, r.code.trim()]));
  const sameCode = (a: Map<string, string>, b: Map<string, string>) => [...b].filter(([k, v]) => a.get(k) === v).length;
  const trial1EqualsBaseline = async (last: string, baseline: string) => {
    const base = await codeMap(baseline);
    const rows = await loadRun(last);
    return rows.filter((r) => (r.trace as ReflexionTrace).trials[0]!.code.trim() === base.get(r.task_id)).length;
  };

  const sb = await summary(RUNS.t0.baseline);
  const sr = await summary(RUNS.t0.last);
  const maxIter = t0LastRows.filter((r) => (r.trace as ReflexionTrace).stop_reason === "max_iterations");

  const det: Record<string, string> = {};
  for (const s of ["baseline", "reflexion"]) {
    const check = `${s}_${MODEL}_seed1_detcheck`;
    if (existsSync(join("results", check, "results.jsonl"))) {
      const b = await codeMap(check);
      det[s] = `${sameCode(await codeMap(`${s}_${MODEL}_seed0_full`), b)}/${b.size}`;
    }
  }

  return {
    cost_t0: {
      llm_calls: { baseline: sb.llm_calls, reflexion: sr.llm_calls, ratio: +(sr.llm_calls / sb.llm_calls).toFixed(2) },
      tokens_ratio: +((sr.prompt_tokens + sr.completion_tokens) / (sb.prompt_tokens + sb.completion_tokens)).toFixed(2),
      minutes: { baseline: +(sb.total_solve_ms / 60000).toFixed(1), reflexion: +(sr.total_solve_ms / 60000).toFixed(1) },
      time_ratio: +(sr.total_solve_ms / sb.total_solve_ms).toFixed(2),
    },
    trials_t0: trialStats(t0LastRows),
    trials_t02: t02.map((s) => trialStats(s.lastRows)),
    t0_max_iterations_problems: maxIter.length,
    t0_best_trial_is_1_among_those: maxIter.filter((r) => (r.trace as ReflexionTrace).best_trial === 1).length,
    t0_correct_without_passing_all_internal: t0LastRows.filter((r) => r.passed && (r.trace as ReflexionTrace).stop_reason !== "passed_internal").length,
    trial1_equals_baseline: {
      t0: await trial1EqualsBaseline(RUNS.t0.last, RUNS.t0.baseline),
      t02: await Promise.all(RUNS.t02.map((r) => trial1EqualsBaseline(r.last, r.baseline))),
    },
    baseline_code_changed_t0_vs_t02_seed0: 164 - sameCode(await codeMap(RUNS.t0.baseline), await codeMap(RUNS.t02[0]!.baseline)),
    determinism_seed1_vs_seed0_at_t0: det,
    internal_test_signal_t0: internalSignal(t0LastRows),
    reflections_questioning_a_test: reflectionsQuestioningTests([t0LastRows, ...t02.map((s) => s.lastRows)]),
    compute_all_runs: await computeTotals(),
  };
}

/**
 * Paper-style quality of the internal-test signal (Shinn et al., Table 2):
 * false negative = a correct program fails some internal test;
 * false positive = all internal tests pass but the hidden tests fail.
 */
function internalSignal(rows: ProblemRecord[], baseline: Outcomes = t0.baseline) {
  const t = (r: ProblemRecord) => r.trace as ReflexionTrace;
  // Trial 1 is the baseline's code (identical on 164/164 at temperature 0),
  // so its hidden-test outcome is the baseline's.
  const correctFirst = rows.filter((r) => baseline.get(r.task_id) === true);
  const fn = correctFirst.filter((r) => {
    const first = t(r).trials[0]!;
    return first.internal_passed < first.internal_total;
  }).length;
  const allPassed = rows.filter((r) => t(r).stop_reason === "passed_internal");
  const fp = allPassed.filter((r) => !r.passed).length;
  return {
    false_negative: { correct_first_attempts: correctFirst.length, failing_some_internal_test: fn, rate: +(fn / correctFirst.length).toFixed(4) },
    false_positive: { all_internal_passed: allPassed.length, hidden_failed: fp, rate: +(fp / allPassed.length).toFixed(4) },
  };
}

/** How many reflections say that a test itself may be wrong (keyword search, all four "return last" runs). */
function reflectionsQuestioningTests(runs: ProblemRecord[][]) {
  // Narrow phrasings, plus a broader "test/expected/docstring … wrong/incorrect/…" window.
  const narrow = /(tests?( case| cases)? (is|are|seems?|appears?|might be|may be|could be) (wrong|incorrect|mistaken|flawed|inconsistent))|(incorrect (test|expected))|(expected (value|output|result)s? (is|are|in the test) (wrong|incorrect))|(test (itself )?(is|has) (an )?(error|mistake))/i;
  const broad = /(test|expected|docstring).{0,60}(wrong|incorrect|contradict|inconsistent|mistake|error in the test)/i;
  const pat = { test: (x: string) => narrow.test(x) || broad.test(x) };
  let total = 0;
  let questioning = 0;
  for (const rows of runs)
    for (const r of rows)
      for (const t of (r.trace as ReflexionTrace).trials)
        if (t.reflection) {
          total++;
          if (pat.test(t.reflection)) questioning++;
        }
  return { reflections: total, questioning_a_test: questioning };
}

/** Totals over every run in results/ (including short test runs). */
async function computeTotals() {
  const { loadAllSummaries } = await import("../experiment/results.ts");
  const all = await loadAllSummaries();
  const sum = (f: (s: (typeof all)[number]) => number) => all.reduce((a, s) => a + f(s), 0);
  return {
    runs: all.length,
    problems_solved: sum((s) => s.num_problems),
    llm_calls: sum((s) => s.llm_calls),
    prompt_tokens: sum((s) => s.prompt_tokens),
    completion_tokens: sum((s) => s.completion_tokens),
    solve_hours: +(sum((s) => s.total_solve_ms) / 3_600_000).toFixed(2),
  };
}

await mkdir("docs/data", { recursive: true });
await writeFile("docs/data/analysis.json", JSON.stringify(analysis, null, 2) + "\n");

// ---- figures ----------------------------------------------------------------

const pct = (x: number) => x * 100;
const fig1 = barChart([
  {
    label: "Temperature 0 (1 run)",
    bars: [
      { v: pct(analysis.t0.pass_at_1.baseline), color: "var(--c-base)" },
      { v: pct(analysis.t0.pass_at_1.last), color: "var(--c-last)" },
      { v: pct(analysis.t0.pass_at_1.best), color: "var(--c-best)" },
    ],
  },
  {
    label: "Temperature 0.2 (mean ± std, 3 seeds)",
    bars: [
      { v: analysis.t02.mean_std_pct.baseline.mean, sd: analysis.t02.mean_std_pct.baseline.std, color: "var(--c-base)" },
      { v: analysis.t02.mean_std_pct.last.mean, sd: analysis.t02.mean_std_pct.last.std, color: "var(--c-last)" },
      { v: analysis.t02.mean_std_pct.best_from_traces.mean, sd: analysis.t02.mean_std_pct.best_from_traces.std, color: "var(--c-best)", hatch: true },
    ],
  },
]);
const fig2 = fixedBrokenChart([
  { label: "T 0", fixed: analysis.t0.last_vs_baseline.only_b.length, broken: analysis.t0.last_vs_baseline.only_a.length },
  ...analysis.t02.per_seed.map((s) => ({ label: `T 0.2 s${s.seed}`, fixed: s.last_vs_baseline.only_b.length, broken: s.last_vs_baseline.only_a.length })),
]);

let html = await readFile("docs/report/index.html", "utf8");
html = inject(html, "pass_at_1", fig1);
html = inject(html, "fixed_broken", fig2);
await writeFile("docs/report/index.html", html);

console.log(JSON.stringify({ t0: analysis.t0.pass_at_1, t0_best_trace_check: analysis.t0.best_trace_matches_real_run, t02: analysis.t02.mean_std_pct, internal_tests_t0: analysis.internal_tests.t0, docstring_overlap: analysis.docstring_overlap }, null, 2));
console.log("Wrote docs/data/analysis.json and the figures in docs/report/index.html");

function inject(doc: string, name: string, svg: string): string {
  const re = new RegExp(`(<!-- FIGURE:${name} START -->)[\\s\\S]*?(<!-- FIGURE:${name} END -->)`);
  if (!re.test(doc)) throw new Error(`docs/report/index.html has no FIGURE:${name} markers`);
  return doc.replace(re, `$1\n${svg}\n$2`);
}

interface Bar { v: number; sd?: number; color: string; hatch?: boolean }

/** Grouped bar chart of pass@1 (%), y-axis 84..94. */
function barChart(groups: { label: string; bars: Bar[] }[]): string {
  const y0 = 280, top = 40, lo = 84, hi = 94, k = (y0 - top) / (hi - lo);
  const y = (v: number) => +(y0 - (v - lo) * k).toFixed(1);
  const parts: string[] = [];
  for (let t = lo; t <= hi; t += 2) {
    parts.push(`<line x1="60" y1="${y(t)}" x2="710" y2="${y(t)}" stroke="var(--border)"/>`);
    parts.push(`<text x="52" y="${y(t) + 4}" text-anchor="end" class="muted" font-size="11">${t}%</text>`);
  }
  groups.forEach((g, gi) => {
    const gx = 95 + gi * 325;
    g.bars.forEach((b, bi) => {
      const x = gx + bi * 72, cx = x + 31;
      parts.push(`<rect x="${x}" y="${y(b.v)}" width="62" height="${+(y0 - y(b.v)).toFixed(1)}" fill="${b.color}"${b.hatch ? ' fill-opacity="0.55" stroke="' + b.color + '" stroke-width="2" stroke-dasharray="5 3"' : ""}/>`);
      let labelY = y(b.v) - 8;
      if (b.sd !== undefined) {
        const a = y(b.v + b.sd), c = y(b.v - b.sd);
        parts.push(`<g stroke="var(--text)" stroke-width="1.5"><line x1="${cx}" y1="${a}" x2="${cx}" y2="${c}"/><line x1="${cx - 6}" y1="${a}" x2="${cx + 6}" y2="${a}"/><line x1="${cx - 6}" y1="${c}" x2="${cx + 6}" y2="${c}"/></g>`);
        labelY = a - 6;
      }
      parts.push(`<text x="${cx}" y="${+labelY.toFixed(1)}" text-anchor="middle" font-weight="600">${b.v.toFixed(1)}</text>`);
    });
    parts.push(`<text x="${gx + 103}" y="306" text-anchor="middle">${g.label}</text>`);
  });
  const legend = `<g font-size="12" transform="translate(72,8)"><rect width="12" height="12" fill="var(--c-base)"/><text x="18" y="11">Baseline</text><rect x="100" width="12" height="12" fill="var(--c-last)"/><text x="118" y="11">Reflexion (return last)</text><rect x="290" width="12" height="12" fill="var(--c-best)"/><text x="308" y="11">Return best attempt (dashed: from traces)</text></g>`;
  return `<svg viewBox="0 0 720 320" role="img" aria-label="pass@1 by strategy and temperature"><g font-size="12">${parts.join("")}</g>${legend}</svg>`;
}

/** Horizontal diverging bars: problems Reflexion (last) fixed vs broke, relative to the baseline. */
function fixedBrokenChart(rows: { label: string; fixed: number; broken: number }[]): string {
  const cx = 360, k = 26, rowH = 34;
  const parts: string[] = [];
  rows.forEach((r, i) => {
    const yy = 40 + i * rowH;
    parts.push(`<text x="20" y="${yy + 16}" font-size="12">${r.label}</text>`);
    parts.push(`<rect x="${cx - r.broken * k}" y="${yy}" width="${r.broken * k}" height="22" fill="var(--bad)" fill-opacity="0.8"/>`);
    parts.push(`<rect x="${cx}" y="${yy}" width="${r.fixed * k}" height="22" fill="var(--good)" fill-opacity="0.85"/>`);
    parts.push(`<text x="${cx - r.broken * k - 6}" y="${yy + 16}" text-anchor="end" font-size="12" font-weight="600">${r.broken}</text>`);
    parts.push(`<text x="${cx + r.fixed * k + 6}" y="${yy + 16}" font-size="12" font-weight="600">${r.fixed}</text>`);
  });
  const h = 40 + rows.length * rowH + 10;
  return `<svg viewBox="0 0 720 ${h}" role="img" aria-label="Problems fixed and broken by Reflexion"><text x="${cx - 10}" y="22" text-anchor="end" font-size="12" class="muted">broken (baseline passed, Reflexion failed)</text><text x="${cx + 10}" y="22" font-size="12" class="muted">fixed (baseline failed, Reflexion passed)</text>${parts.join("")}<line x1="${cx}" y1="32" x2="${cx}" y2="${h - 6}" stroke="var(--muted)"/></svg>`;
}
