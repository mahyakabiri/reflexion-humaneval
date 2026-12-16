/**
 * Self-Reflection.
 *
 * Paper: given a failed attempt and its feedback, the Self-Reflection model
 * writes a short verbal explanation of what went wrong and what to do
 * differently. This text is the "verbal reinforcement" stored in memory.
 */
import type { HumanEvalProblem } from "../data/humaneval.ts";
import type { ChatMessage, LlmClient } from "../llm/client.ts";

export interface ReflectionInput {
  problem: HumanEvalProblem;
  code: string;
  feedback: string;
  seed: number;
  /** Ablation, not in the paper. Default false. */
  testsMayBeWrong?: boolean;
  /** Sampling temperature. Default 0. */
  temperature?: number;
}

const SYSTEM_PROMPT =
  "You are a Python programming assistant. You will be given a function implementation and the " +
  "results of unit tests on it. Write a few sentences explaining why the implementation is wrong, " +
  "according to the tests, and what should be done differently. You will use this as a hint when " +
  "you try again later. Only give the few-sentence explanation, not an implementation.";

/** Extra sentence used only by the testsMayBeWrong ablation (not in the paper). */
export const TESTS_MAY_BE_WRONG_NOTE =
  " Note: a unit test itself may be wrong; if a failing test contradicts the docstring, say so.";

/** Builds the chat messages for one reflection call. */
export function buildReflectionMessages(input: ReflectionInput): ChatMessage[] {
  const user = [
    "[function to implement]",
    input.problem.prompt.trimEnd(),
    "",
    "[implementation]",
    "```python",
    input.code.trimEnd(),
    "```",
    "",
    "[unit test results]",
    input.feedback,
    "",
    "[reflection]",
  ].join("\n");
  return [
    { role: "system", content: SYSTEM_PROMPT + (input.testsMayBeWrong ? TESTS_MAY_BE_WRONG_NOTE : "") },
    { role: "user", content: user },
  ];
}

/** Returns the reflection text (prose only). */
export async function selfReflect(input: ReflectionInput, llm: LlmClient): Promise<string> {
  const reply = await llm.chat(buildReflectionMessages(input), {
    temperature: input.temperature ?? 0,
    seed: input.seed,
    maxTokens: 400,
  });
  return stripCode(reply.content);
}

/** Removes fenced code blocks, so only the explanation is stored in memory. */
export function stripCode(text: string): string {
  return text
    .replace(/```[\s\S]*?(```|$)/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
