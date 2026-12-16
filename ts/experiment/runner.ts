/**
 * Runs a strategy over a set of HumanEval problems and records pass@1.
 *
 * For each problem:
 *   1. strategy.solve(problem)  -> final code        (the method)
 *   2. evaluateHumanEval(code)  -> pass / fail       (hidden tests, scoring only)
 *   3. append one line to results.jsonl, update summary.json
 */
import type { HumanEvalProblem } from "../data/humaneval.ts";
import { passAt1 } from "../eval/metrics.ts";
import { evaluateHumanEval } from "../exec/pythonExecutor.ts";
import type { LlmClient } from "../llm/client.ts";
import { NotImplementedError } from "../reflexion/todo.ts";
import { type ProblemRecord, type RunSummary, RunStore } from "./results.ts";
import type { Strategy } from "./types.ts";

export interface RunOptions {
  runId: string;
  strategy: Strategy;
  problems: HumanEvalProblem[];
  llm: LlmClient;
  llmBaseUrl: string;
  seed: number;
  maxIterations: number;
  /** Sampling temperature passed to the strategy. Default 0. */
  temperature?: number;
  execTimeoutMs: number;
  resultsRoot?: string;
}

export async function runExperiment(opts: RunOptions): Promise<RunSummary> {
  const store = new RunStore(opts.runId, opts.resultsRoot);
  await store.init({
    run_id: opts.runId,
    strategy: opts.strategy.name,
    model: opts.llm.model,
    llm_base_url: opts.llmBaseUrl,
    seed: opts.seed,
    max_iterations: opts.maxIterations,
    temperature: opts.temperature ?? 0,
    exec_timeout_ms: opts.execTimeoutMs,
    num_problems: opts.problems.length,
    task_ids: opts.problems.map((p) => p.task_id),
    started_at: new Date().toISOString(),
  });

  const records = await store.loadRecords();
  const done = new Set(records.map((r) => r.task_id));
  const todo = opts.problems.filter((p) => !done.has(p.task_id));
  if (done.size > 0) {
    console.log(`Resuming ${opts.runId}: ${done.size} done, ${todo.length} left.`);
  }

  for (const [i, problem] of todo.entries()) {
    const prefix = `[${done.size + i + 1}/${opts.problems.length}] ${problem.task_id}`;
    const record = await solveAndEvaluate(problem, opts, (m) => console.log(`${prefix} ${m}`));
    records.push(record);
    await store.append(record);

    const summary = summarize(opts, records);
    await store.writeSummary(summary);
    console.log(
      `${prefix} ${record.passed ? "PASS" : "FAIL"}` +
        `${record.exec_error ? ` (${record.exec_error})` : ""}` +
        ` | running pass@1 = ${(summary.pass_at_1 * 100).toFixed(1)}%`,
    );
  }

  const summary = summarize(opts, records);
  await store.writeSummary(summary);
  return summary;
}

async function solveAndEvaluate(
  problem: HumanEvalProblem,
  opts: RunOptions,
  log: (m: string) => void,
): Promise<ProblemRecord> {
  const usageBefore = { ...opts.llm.usage };
  const base = {
    task_id: problem.task_id,
    strategy: opts.strategy.name,
    model: opts.llm.model,
    seed: opts.seed,
  };

  const solveStart = Date.now();
  let code = "";
  let iterations = 0;
  let trace: unknown;
  let solveError: string | undefined;
  try {
    const result = await opts.strategy.solve(problem, {
      llm: opts.llm,
      seed: opts.seed,
      maxIterations: opts.maxIterations,
      temperature: opts.temperature ?? 0,
      log,
    });
    code = result.code;
    iterations = result.iterations;
    trace = result.trace;
  } catch (error) {
    // A missing piece of the method should stop the run, not fill it with failures.
    if (error instanceof NotImplementedError) throw error;
    solveError = error instanceof Error ? error.message : String(error);
    log(`solve error: ${solveError}`);
  }
  const solveMs = Date.now() - solveStart;

  let passed = false;
  let execStatus: ProblemRecord["exec_status"] = "not_run";
  let execError: string | undefined;
  let evalMs = 0;
  if (solveError === undefined) {
    const exec = await evaluateHumanEval(problem, code, { timeoutMs: opts.execTimeoutMs });
    passed = exec.status === "passed";
    execStatus = exec.status;
    execError = exec.error;
    evalMs = exec.durationMs;
  }

  return {
    ...base,
    passed,
    exec_status: execStatus,
    ...(execError !== undefined && { exec_error: execError }),
    code,
    iterations,
    ...(trace !== undefined && { trace }),
    ...(solveError !== undefined && { solve_error: solveError }),
    solve_ms: solveMs,
    eval_ms: evalMs,
    llm_calls: opts.llm.usage.calls - usageBefore.calls,
    prompt_tokens: opts.llm.usage.promptTokens - usageBefore.promptTokens,
    completion_tokens: opts.llm.usage.completionTokens - usageBefore.completionTokens,
    finished_at: new Date().toISOString(),
  };
}

function summarize(opts: RunOptions, records: ProblemRecord[]): RunSummary {
  const sum = (f: (r: ProblemRecord) => number) => records.reduce((acc, r) => acc + f(r), 0);
  return {
    run_id: opts.runId,
    strategy: opts.strategy.name,
    model: opts.llm.model,
    seed: opts.seed,
    num_problems: records.length,
    num_passed: records.filter((r) => r.passed).length,
    pass_at_1: passAt1(records),
    num_solve_errors: records.filter((r) => r.solve_error !== undefined).length,
    mean_iterations: records.length ? sum((r) => r.iterations) / records.length : 0,
    llm_calls: sum((r) => r.llm_calls),
    prompt_tokens: sum((r) => r.prompt_tokens),
    completion_tokens: sum((r) => r.completion_tokens),
    total_solve_ms: sum((r) => r.solve_ms),
    updated_at: new Date().toISOString(),
  };
}
