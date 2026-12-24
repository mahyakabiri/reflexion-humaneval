/**
 * Usage:
 *   npm run experiment -- --strategy baseline --limit 10
 *   npm run experiment -- --strategy reflexion --seeds 0,1,2 --max-iters 5
 *
 * Options:
 *   --strategy <name>     baseline | reflexion | reflexion-best | reflexion-tmbw (default: baseline)
 *   --seeds <list>        comma-separated, one run each (default: SEED from .env, else 0)
 *   --limit <n>           only the first n problems     (default: all 164)
 *   --tasks <ids>         comma-separated task ids, e.g. HumanEval/0,HumanEval/5
 *   --max-iters <n>       Reflexion iterations          (default: 5)
 *   --exec-timeout <ms>   time limit for the hidden-test run (default: 10000)
 *   --llm-timeout <ms>    time limit per LLM request    (default: 120000)
 *   --temperature <t>     sampling temperature for all LLM calls (default 0 = greedy).
 *                         When t != 0, "_t<t>" is added to the results folder name.
 *   --run-name <name>     suffix for the results folder
 *
 * Results go to results/<strategy>_<model>_seed<seed>[_<run-name>]/.
 * Re-running the same command resumes where it stopped.
 */
import { parseArgs } from "node:util";

import { defaultSeed, loadLlmConfig } from "../config/env.ts";
import { loadHumanEval, selectProblems } from "../data/humaneval.ts";
import { meanStd } from "../eval/metrics.ts";
import { slug } from "../experiment/results.ts";
import { runExperiment } from "../experiment/runner.ts";
import { LlmClient } from "../llm/client.ts";
import { NotImplementedError } from "../reflexion/todo.ts";
import { STRATEGIES } from "../strategies/index.ts";

const { values } = parseArgs({
  options: {
    strategy: { type: "string", default: "baseline" },
    seeds: { type: "string" },
    limit: { type: "string" },
    tasks: { type: "string" },
    "max-iters": { type: "string", default: "5" },
    "exec-timeout": { type: "string", default: "10000" },
    "llm-timeout": { type: "string", default: "120000" },
    temperature: { type: "string", default: "0" },
    "run-name": { type: "string" },
  },
});

const strategy = STRATEGIES[values.strategy];
if (!strategy) {
  console.error(`Unknown strategy "${values.strategy}". Choose one of: ${Object.keys(STRATEGIES).join(", ")}`);
  process.exit(1);
}

const seeds = values.seeds ? values.seeds.split(",").map((s) => toInt(s, "--seeds")) : [defaultSeed()];
const temperature = Number.parseFloat(values.temperature);
if (!Number.isFinite(temperature) || temperature < 0 || temperature > 2) {
  console.error(`--temperature must be a number between 0 and 2, got "${values.temperature}"`);
  process.exit(1);
}
const config = loadLlmConfig();
const allProblems = await loadHumanEval();
const problems = selectProblems(allProblems, {
  ...(values.limit !== undefined && { limit: toInt(values.limit, "--limit") }),
  ...(values.tasks !== undefined && { taskIds: values.tasks.split(",").map((t) => t.trim()) }),
});
if (problems.length === 0) {
  console.error("No problems selected.");
  process.exit(1);
}

const passRates: number[] = [];
for (const seed of seeds) {
  const runId = [strategy.name, slug(config.model), `seed${seed}`, temperature !== 0 ? `t${temperature}` : undefined, values["run-name"]].filter(Boolean).join("_");
  console.log(`\n=== ${runId}: ${problems.length} problems ===`);

  // A fresh client per seed, so token counts are per run.
  const llm = new LlmClient(config, { timeoutMs: toInt(values["llm-timeout"], "--llm-timeout") });
  try {
    const summary = await runExperiment({
      runId,
      strategy,
      problems,
      llm,
      llmBaseUrl: config.baseUrl,
      seed,
      maxIterations: toInt(values["max-iters"], "--max-iters"),
      temperature,
      execTimeoutMs: toInt(values["exec-timeout"], "--exec-timeout"),
    });
    passRates.push(summary.pass_at_1);
    console.log(
      `=== ${runId}: pass@1 = ${(summary.pass_at_1 * 100).toFixed(1)}% ` +
        `(${summary.num_passed}/${summary.num_problems}), results in results/${runId}/`,
    );
  } catch (error) {
    if (error instanceof NotImplementedError) {
      console.error(`\n${error.message}`);
      process.exit(2);
    }
    throw error;
  }
}

if (passRates.length > 1) {
  const { mean, std } = meanStd(passRates);
  console.log(`\npass@1 over ${passRates.length} seeds: ${(mean * 100).toFixed(1)}% ± ${(std * 100).toFixed(1)}`);
}

function toInt(raw: string, flag: string): number {
  const n = Number.parseInt(raw, 10);
  if (Number.isNaN(n)) {
    console.error(`${flag} expects a number, got "${raw}"`);
    process.exit(1);
  }
  return n;
}
