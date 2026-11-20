/**
 * Helpers that turn model output into a runnable Python program.
 */
import type { HumanEvalProblem } from "../data/humaneval.ts";

/**
 * Combines the HumanEval prompt with the model's code.
 *
 * Two cases:
 * 1. The model returned the whole function (`def entry_point(...)`): put it
 *    after the prompt. The prompt keeps its imports and helper functions, and
 *    the model's definition replaces the docstring-only stub (in Python the
 *    later `def` wins; a function whose body is just a docstring is valid).
 * 2. The model returned only the body: append it to the prompt.
 */
export function buildProgram(problem: Pick<HumanEvalProblem, "prompt" | "entry_point">, code: string): string {
  const definesEntryPoint = new RegExp(`^\\s*(async\\s+)?def\\s+${escapeRegExp(problem.entry_point)}\\s*\\(`, "m");
  if (definesEntryPoint.test(code)) {
    return `${problem.prompt}\n\n${code}\n`;
  }
  return `${problem.prompt}${code}\n`;
}

/** The program used for the official (hidden) evaluation. */
export function buildHumanEvalTestProgram(problem: HumanEvalProblem, code: string): string {
  return `${buildProgram(problem, code)}\n\n${problem.test}\n\ncheck(${problem.entry_point})\n`;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
