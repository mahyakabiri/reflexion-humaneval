/**
 * Actor.
 *
 * Paper: the Actor is the LLM that produces the implementation. On later
 * trials it is conditioned on the reflections stored in memory.
 * Two modes:
 *   - first trial: plain prompt, same wording as the baseline, so trial 1 of
 *     Reflexion is directly comparable to the baseline;
 *   - later trials: the previous code, its test feedback (short-term memory)
 *     and the reflections (long-term memory) are added to the prompt.
 */
import type { HumanEvalProblem } from "../data/humaneval.ts";
import type { ChatMessage, LlmClient } from "../llm/client.ts";
import { extractPythonCode } from "../llm/extractCode.ts";

export interface ActorInput {
  problem: HumanEvalProblem;
  /** Previous attempt, if any. */
  previousCode?: string;
  /** Evaluator feedback on the previous attempt, if any. */
  feedback?: string;
  /** Reflections from memory. */
  reflections: string[];
  seed: number;
  /** Sampling temperature. Default 0. */
  temperature?: number;
}

/** Same as the baseline system prompt (ts/strategies/baseline.ts). */
const FIRST_SYSTEM_PROMPT =
  "You are an expert Python programmer. Complete the given Python function. " +
  "Return the complete function (signature and body) in a single ```python code block, with no explanation.";

const RETRY_SYSTEM_PROMPT =
  "You are an expert Python programmer. You will be given a function to implement, your previous " +
  "implementation, the results of unit tests on it, and your own reflections on what went wrong. " +
  "Use them to write an improved implementation. " +
  "Return the complete function (signature and body) in a single ```python code block, with no explanation.";

/** Builds the chat messages for one Actor call (exported so tests can inspect it). */
export function buildActorMessages(input: ActorInput): ChatMessage[] {
  if (input.previousCode === undefined) {
    return [
      { role: "system", content: FIRST_SYSTEM_PROMPT },
      { role: "user", content: input.problem.prompt },
    ];
  }

  const parts = [
    "[function to implement]",
    input.problem.prompt.trimEnd(),
    "",
    "[previous implementation]",
    "```python",
    input.previousCode.trimEnd(),
    "```",
    "",
    "[unit test results]",
    input.feedback ?? "(no feedback)",
  ];
  if (input.reflections.length > 0) {
    parts.push("", "[reflections, oldest first]");
    input.reflections.forEach((r, i) => parts.push(`${i + 1}. ${r}`));
  }
  parts.push("", "[improved implementation]");

  return [
    { role: "system", content: RETRY_SYSTEM_PROMPT },
    { role: "user", content: parts.join("\n") },
  ];
}

/** Calls the LLM and returns Python code (the complete function, usually). */
export async function generateImplementation(input: ActorInput, llm: LlmClient): Promise<string> {
  const reply = await llm.chat(buildActorMessages(input), {
    temperature: input.temperature ?? 0,
    seed: input.seed,
    maxTokens: 1024,
  });
  return extractPythonCode(reply.content);
}
