/**
 * Evaluator.
 *
 * Paper: the evaluator scores the Actor's output. For code, that means
 * running the internal tests and turning the result into feedback text that
 * the Self-Reflection model and the Actor can read.
 */
import type { AssertionsRunResult } from "../exec/pythonExecutor.ts";
import { NotImplementedError } from "./todo.ts";

/**
 * TODO(Mahya): implement.
 * Input is what runAssertions() returns (per-test passed / error / actual).
 */
export function formatFeedback(run: AssertionsRunResult): string {
  void run;
  throw new NotImplementedError("formatFeedback");
}
