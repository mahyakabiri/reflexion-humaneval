/**
 * The Reflexion loop (Algorithm 1 in Shinn et al., 2023), as a Strategy the
 * experiment runner can call.
 *
 *   tests  <- generateInternalTests(problem)            (self-written tests)
 *   code_1 <- Actor(problem)                            (trial 1 = baseline prompt)
 *   for t = 1 .. maxIterations:
 *       run_t      <- runAssertions(code_t, tests)       (Evaluator)
 *       if run_t passes every internal test: stop
 *       if t == maxIterations: stop
 *       feedback_t <- formatFeedback(run_t)
 *       sr_t       <- selfReflect(code_t, feedback_t)    (Self-Reflection)
 *       memory.add(sr_t)                                 (long-term memory, last 3)
 *       code_t+1   <- Actor(problem, code_t, feedback_t, memory)
 *   return the last code
 *
 * The hidden tests (problem.test / canonical_solution) are never used here:
 * the runner scores the returned code afterwards.
 *
 * Returned code: the LAST attempt, as in the paper. The trace also records
 * which attempt scored best on the internal tests, so "return best attempt"
 * can be compared later as a variant.
 */
import type { AssertionsRunResult } from "../exec/pythonExecutor.ts";
import { runAssertions } from "../exec/pythonExecutor.ts";
import type { HumanEvalProblem } from "../data/humaneval.ts";
import type { SolveContext, SolveResult, Strategy } from "../experiment/types.ts";
import { generateImplementation } from "./actor.ts";
import { formatFeedback, internalScore } from "./evaluator.ts";
import { DEFAULT_MEMORY_CAPACITY, ReflexionMemory } from "./memory.ts";
import { selfReflect } from "./selfReflect.ts";
import { DEFAULT_MAX_TESTS, generateInternalTests } from "./testGen.ts";

/** One trial, saved in results.jsonl for later analysis. */
export interface TrialTrace {
  trial: number;
  code: string;
  internal_passed: number;
  internal_total: number;
  program_error?: string;
  feedback: string;
  /** Reflection written after this trial failed (absent on the last/passing trial). */
  reflection?: string;
  failed_tests: { test: string; error?: string; actual?: string }[];
}

export interface ReflexionTrace {
  internal_tests: string[];
  memory_capacity: number;
  /** "passed_internal" | "max_iterations" | "no_internal_tests" */
  stop_reason: string;
  /** Trial number (1-based) with the highest internal score. */
  best_trial: number;
  trials: TrialTrace[];
}

export interface ReflexionOptions {
  /** Strategy name, used in result folder names. */
  name: string;
  /**
   * Which attempt to return. "last" = as in the paper (default).
   * "best" = ablation: the trial with the highest internal-test pass
   * fraction (ties: the earliest such trial).
   */
  returnAttempt: "last" | "best";
  /**
   * Ablation: tell the self-reflection that a unit test itself may be wrong
   * (selfReflect's testsMayBeWrong option). Default false = the paper's prompt.
   */
  testsMayBeWrong?: boolean;
}

/** Builds a Reflexion strategy; the two exported variants differ only in returnAttempt. */
export function makeReflexionStrategy(options: ReflexionOptions): Strategy {
  return {
    name: options.name,
    solve: (problem, ctx) => solveReflexion(problem, ctx, options),
  };
}

/** The paper's version: returns the last attempt. */
export const reflexionStrategy: Strategy = makeReflexionStrategy({ name: "reflexion", returnAttempt: "last" });

/** Ablation: returns the attempt that scored best on the internal tests. */
export const reflexionBestStrategy: Strategy = makeReflexionStrategy({ name: "reflexion-best", returnAttempt: "best" });

/** Ablation: returns the last attempt, but the reflection is told that a test may be wrong. */
export const reflexionTmbwStrategy: Strategy = makeReflexionStrategy({ name: "reflexion-tmbw", returnAttempt: "last", testsMayBeWrong: true });

async function solveReflexion(
  problem: HumanEvalProblem,
  ctx: SolveContext,
  options: ReflexionOptions,
): Promise<SolveResult> {
  const maxIterations = Math.max(1, ctx.maxIterations);
  const memory = new ReflexionMemory(DEFAULT_MEMORY_CAPACITY);

  // 1. Self-written tests: the only evaluation signal inside the loop.
  const tests = await generateInternalTests(problem, ctx.llm, { seed: ctx.seed, maxTests: DEFAULT_MAX_TESTS, temperature: ctx.temperature });
  ctx.log(`internal tests: ${tests.length}`);

  // 2. First attempt (same prompt as the baseline).
  let code = await generateImplementation({ problem, reflections: [], seed: ctx.seed, temperature: ctx.temperature }, ctx.llm);

  const trace: ReflexionTrace = {
    internal_tests: tests,
    memory_capacity: memory.capacity,
    stop_reason: "max_iterations",
    best_trial: 1,
    trials: [],
  };

  // Without internal tests there is nothing to reflect on: keep trial 1.
  if (tests.length === 0) {
    trace.stop_reason = "no_internal_tests";
    trace.trials.push({ trial: 1, code, internal_passed: 0, internal_total: 0, feedback: "", failed_tests: [] });
    return { code, iterations: 1, trace };
  }

  let bestScore = -1;
  for (let t = 1; t <= maxIterations; t++) {
    // 3. Evaluator: run the internal tests and turn them into text.
    const run = await runAssertions(problem, code, tests);
    const feedback = formatFeedback(run);
    const trial = toTrialTrace(t, code, run, feedback);
    trace.trials.push(trial);

    const score = internalScore(run);
    if (score > bestScore) {
      bestScore = score;
      trace.best_trial = t;
    }
    ctx.log(`trial ${t}: internal ${trial.internal_passed}/${trial.internal_total}`);

    if (run.allPassed) {
      trace.stop_reason = "passed_internal";
      break;
    }
    if (t === maxIterations) break;

    // 4. Self-reflection on the failure, stored in long-term memory.
    const reflection = await selfReflect(
      { problem, code, feedback, seed: ctx.seed, temperature: ctx.temperature, testsMayBeWrong: options.testsMayBeWrong ?? false },
      ctx.llm,
    );
    trial.reflection = reflection;
    memory.add(reflection);

    // 5. Actor tries again with short-term (code + feedback) and long-term (reflections) memory.
    code = await generateImplementation(
      { problem, previousCode: code, feedback, reflections: memory.getReflections(), seed: ctx.seed, temperature: ctx.temperature },
      ctx.llm,
    );
  }

  const finalCode = options.returnAttempt === "best" ? trace.trials[trace.best_trial - 1]!.code : code;
  return { code: finalCode, iterations: trace.trials.length, trace };
}

/** Compact, JSON-friendly record of one trial. */
function toTrialTrace(trial: number, code: string, run: AssertionsRunResult, feedback: string): TrialTrace {
  return {
    trial,
    code,
    internal_passed: run.results.filter((r) => r.passed).length,
    internal_total: run.results.length,
    ...(run.programError !== undefined && { program_error: run.programError }),
    feedback,
    failed_tests: run.results
      .filter((r) => !r.passed)
      .map((r) => ({
        test: r.test,
        ...(r.error !== undefined && { error: r.error }),
        ...(r.actual !== undefined && { actual: r.actual }),
      })),
  };
}
