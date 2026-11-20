/**
 * Actor.
 *
 * Paper: the Actor is the LLM that produces the implementation. On later
 * trials it is conditioned on the reflections stored in memory.
 */
import type { HumanEvalProblem } from "../data/humaneval.ts";
import type { LlmClient } from "../llm/client.ts";
import { NotImplementedError } from "./todo.ts";

export interface ActorInput {
  problem: HumanEvalProblem;
  /** Previous attempt, if any. */
  previousCode?: string;
  /** Evaluator feedback on the previous attempt, if any. */
  feedback?: string;
  /** Reflections from memory. */
  reflections: string[];
  seed: number;
}

/**
 * TODO(Mahya): implement.
 * Should return Python code (tip: extractPythonCode() from ../llm/extractCode.ts).
 */
export async function generateImplementation(input: ActorInput, llm: LlmClient): Promise<string> {
  void input;
  void llm;
  throw new NotImplementedError("generateImplementation (Actor)");
}
