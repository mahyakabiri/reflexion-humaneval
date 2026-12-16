/**
 * Prints a table of every run in results/, and mean ± std over seeds for each
 * configuration. A configuration = the run id without "_seed<n>", so runs with
 * a different temperature or run name are never mixed into one mean ± std.
 */
import { meanStd } from "../eval/metrics.ts";
import { loadAllSummaries, loadRunConfig, seedGroupKey } from "../experiment/results.ts";

const summaries = (await loadAllSummaries()).sort((a, b) => a.run_id.localeCompare(b.run_id));
if (summaries.length === 0) {
  console.log("No runs in results/ yet.");
  process.exit(0);
}

const temperature = new Map<string, number>();
for (const s of summaries) {
  // Runs made before --temperature existed have no field and used 0.
  temperature.set(s.run_id, (await loadRunConfig(s.run_id))?.temperature ?? 0);
}

console.table(
  summaries.map((s) => ({
    run: s.run_id,
    temp: temperature.get(s.run_id),
    problems: s.num_problems,
    passed: s.num_passed,
    "pass@1 %": +(s.pass_at_1 * 100).toFixed(1),
    "mean iters": +s.mean_iterations.toFixed(2),
    "llm calls": s.llm_calls,
    errors: s.num_solve_errors,
  })),
);

const groups = new Map<string, { rates: number[]; seeds: number[] }>();
for (const s of summaries) {
  const key = `${seedGroupKey(s.run_id)} | temp ${temperature.get(s.run_id)} | ${s.num_problems} problems`;
  const g = groups.get(key) ?? { rates: [], seeds: [] };
  g.rates.push(s.pass_at_1);
  g.seeds.push(s.seed);
  groups.set(key, g);
}
for (const [key, { rates, seeds }] of groups) {
  const { mean, std, n } = meanStd(rates);
  console.log(`${key}: pass@1 ${(mean * 100).toFixed(1)}% ± ${(std * 100).toFixed(1)} over ${n} seed(s) [${seeds.join(",")}]`);
}
