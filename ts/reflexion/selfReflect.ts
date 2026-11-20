/**
 * Self-Reflection.
 *
 * Paper: given a failed attempt and its feedback, the Self-Reflection model
 * writes a short verbal explanation of what went wrong and what to do
 * differently. This text is the "verbal reinforcement" stored in memory.
 */
import type { HumanEvalProblem } from "../data/humaneval.ts";
import type { LlmClient } from "../llm/client.ts";
import { NotImplementedError } from "./todo.ts";

export interface ReflectionInput {
  problem: HumanEvalProblem;
  code: string;
  feedback: string;
  seed: number;
}

/** TODO(Mahya): implement. Returns the reflection text. */
export async function selfReflect(input: ReflectionInput, llm: LlmClient): Promise<string> {
  void input;
  void llm;
  throw new NotImplementedError("selfReflect");
}
