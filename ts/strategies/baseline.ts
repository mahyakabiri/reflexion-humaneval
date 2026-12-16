/**
 * Baseline: one LLM call per problem, no tests, no reflection.
 * This is the "simple" pass@1 the Reflexion paper compares against, and a
 * smoke test that the whole pipeline (LLM -> executor -> results) works.
 *
 * The prompt is deliberately plain. Feel free to replace it with your own
 * wording; keep it the same across all baseline runs you report.
 */
import { extractPythonCode } from "../llm/extractCode.ts";
import type { Strategy } from "../experiment/types.ts";

const SYSTEM_PROMPT =
  "You are an expert Python programmer. Complete the given Python function. " +
  "Return the complete function (signature and body) in a single ```python code block, with no explanation.";

export const baselineStrategy: Strategy = {
  name: "baseline",
  async solve(problem, ctx) {
    const reply = await ctx.llm.chat(
      [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: problem.prompt },
      ],
      { temperature: ctx.temperature, seed: ctx.seed, maxTokens: 1024 },
    );
    return { code: extractPythonCode(reply.content), iterations: 1, trace: { raw_reply: reply.content } };
  },
};
