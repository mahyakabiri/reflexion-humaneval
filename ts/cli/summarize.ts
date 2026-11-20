/** Prints a table of every run in results/, and mean ± std per strategy/model over seeds. */
import { meanStd } from "../eval/metrics.ts";
import { loadAllSummaries } from "../experiment/results.ts";

const summaries = await loadAllSummaries();
if (summaries.length === 0) {
  console.log("No runs in results/ yet.");
  process.exit(0);
}

console.table(
  summaries.map((s) => ({
    run: s.run_id,
    problems: s.num_problems,
    passed: s.num_passed,
    "pass@1 %": +(s.pass_at_1 * 100).toFixed(1),
    "mean iters": +s.mean_iterations.toFixed(2),
    "llm calls": s.llm_calls,
    errors: s.num_solve_errors,
  })),
);

const groups = new Map<string, number[]>();
for (const s of summaries) {
  const key = `${s.strategy} | ${s.model} | ${s.num_problems} problems`;
  groups.set(key, [...(groups.get(key) ?? []), s.pass_at_1]);
}
for (const [key, rates] of groups) {
  const { mean, std, n } = meanStd(rates);
  console.log(`${key}: pass@1 ${(mean * 100).toFixed(1)}% ± ${(std * 100).toFixed(1)} over ${n} seed(s)`);
}
