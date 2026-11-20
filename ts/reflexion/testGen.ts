/**
 * Internal test generation.
 *
 * Paper: for programming tasks the agent has no access to the hidden tests, so
 * it first writes its own unit tests from the function signature and
 * docstring, and uses them as the evaluator signal.
 */
import type { HumanEvalProblem } from "../data/humaneval.ts";
import type { LlmClient } from "../llm/client.ts";
import { NotImplementedError } from "./todo.ts";

export interface TestGenOptions {
  seed: number;
  /** How many tests to keep. */
  maxTests?: number;
}

/**
 * TODO(Mahya): implement.
 * Should return Python assert statements, e.g. ["assert add(1, 2) == 3", ...],
 * which can be passed to runAssertions().
 */
export async function generateInternalTests(
  problem: HumanEvalProblem,
  llm: LlmClient,
  options: TestGenOptions,
): Promise<string[]> {
  void problem;
  void llm;
  void options;
  throw new NotImplementedError("generateInternalTests");
}
