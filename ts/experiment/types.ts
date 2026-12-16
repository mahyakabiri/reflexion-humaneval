/**
 * The contract between the experiment runner and a solving strategy.
 *
 * A strategy gets one HumanEval problem and returns its FINAL code. The runner
 * then scores that code on the hidden tests. Strategies must never look at
 * `problem.test` or `problem.canonical_solution`.
 */
import type { HumanEvalProblem } from "../data/humaneval.ts";
import type { LlmClient } from "../llm/client.ts";

export interface SolveContext {
  llm: LlmClient;
  seed: number;
  /** Sampling temperature for every LLM call of the strategy (0 = greedy, deterministic). */
  temperature: number;
  /** Max Reflexion iterations (the paper uses a small number of trials). Ignored by the baseline. */
  maxIterations: number;
  /** Prints a line prefixed with the task id. */
  log: (message: string) => void;
}

export interface SolveResult {
  /** Final Python code (whole function, or body only). */
  code: string;
  /** How many attempts/iterations the strategy used. */
  iterations: number;
  /**
   * Anything worth saving for analysis (reflections, internal test results,
   * code per iteration, ...). Must be JSON-serialisable.
   */
  trace?: unknown;
}

export interface Strategy {
  /** Used in result folder names, e.g. "baseline" or "reflexion". */
  name: string;
  solve(problem: HumanEvalProblem, ctx: SolveContext): Promise<SolveResult>;
}
