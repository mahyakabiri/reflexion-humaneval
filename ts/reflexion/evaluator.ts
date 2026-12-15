/**
 * Evaluator.
 *
 * Paper: the evaluator scores the Actor's output. For code, that means
 * running the internal tests and turning the result into feedback text that
 * the Self-Reflection model and the Actor can read.
 * The feedback format follows the paper's programming setup:
 *
 *   Tests passed:
 *   assert f(1) == 2
 *
 *   Tests failed:
 *   assert f(0) == 1 # output: 0
 *   assert f(-1) == 0 # error: ZeroDivisionError: division by zero
 */
import type { AssertionsRunResult } from "../exec/pythonExecutor.ts";

/** Fraction of internal tests passed, 0..1 (0 when there are no tests). */
export function internalScore(run: AssertionsRunResult): number {
  if (run.results.length === 0) return 0;
  return run.results.filter((r) => r.passed).length / run.results.length;
}

/** Turns the per-assert results of runAssertions() into feedback text. */
export function formatFeedback(run: AssertionsRunResult): string {
  // The program did not even run (syntax error, crash at import, timeout):
  // one line explaining that is more useful than N identical failures.
  if (run.programError !== undefined) {
    const what = run.timedOut ? "timed out (infinite loop or far too slow?)" : `failed to run: ${run.programError}`;
    return `The implementation ${what}. No test could be checked.`;
  }

  const passed = run.results.filter((r) => r.passed);
  const failed = run.results.filter((r) => !r.passed);

  const lines: string[] = ["Tests passed:"];
  lines.push(...(passed.length > 0 ? passed.map((r) => r.test) : ["(none)"]));
  lines.push("", "Tests failed:");
  lines.push(...(failed.length > 0 ? failed.map(describeFailure) : ["(none)"]));
  return lines.join("\n");
}

/** One failed test: show the actual value when we have it, else the error. */
function describeFailure(r: AssertionsRunResult["results"][number]): string {
  if (r.actual !== undefined) return `${r.test} # output: ${r.actual}`;
  if (r.error !== undefined && r.error !== "AssertionError") return `${r.test} # error: ${r.error}`;
  return `${r.test} # assertion failed`;
}
