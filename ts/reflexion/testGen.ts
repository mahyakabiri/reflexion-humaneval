/**
 * Internal test generation.
 *
 * Paper: for programming tasks the agent has no access to the hidden tests, so
 * it first writes its own unit tests from the function signature and
 * docstring, and uses them as the evaluator signal.
 * Two sources of tests, in this order:
 *   1. Docstring examples (`>>> f(x)` followed by the expected output). They
 *      are part of the prompt the model sees anyway, so using them is allowed,
 *      and they are almost always correct.
 *   2. Tests the LLM writes (few-shot prompt, one assert per line).
 * Then: keep only one-line asserts that call the entry point, drop duplicates,
 * cut to maxTests (paper: about 6).
 */
import type { HumanEvalProblem } from "../data/humaneval.ts";
import type { ChatMessage, LlmClient } from "../llm/client.ts";
import { extractPythonCode } from "../llm/extractCode.ts";

export interface TestGenOptions {
  seed: number;
  /** How many tests to keep. */
  maxTests?: number;
  /** Set false to use only LLM-written tests (for an ablation). Default true. */
  useDocstringExamples?: boolean;
  /** Sampling temperature. Default 0. */
  temperature?: number;
}

export const DEFAULT_MAX_TESTS = 6;

const SYSTEM_PROMPT =
  "You are an expert Python programmer who writes unit tests. " +
  "You only write Python assert statements, one per line, with no explanation.";

/** One small worked example, so the model sees the exact format we parse. */
const FEW_SHOT_FUNCTION = `def add3(a: int, b: int, c: int) -> int:
    """Return the sum of three integers.
    >>> add3(1, 2, 3)
    6
    """
`;
const FEW_SHOT_TESTS = `\`\`\`python
assert add3(1, 2, 3) == 6
assert add3(0, 0, 0) == 0
assert add3(-1, -2, -3) == -6
assert add3(100, -50, 25) == 75
\`\`\``;

function userPrompt(problem: HumanEvalProblem, n: number): string {
  return (
    `${problem.prompt.trimEnd()}\n\n` +
    `Write ${n} unit tests for \`${problem.entry_point}\`. Rules:\n` +
    `- Each test is ONE line: assert ${problem.entry_point}(...) == <expected value>\n` +
    `- Only use inputs the docstring allows: if it says the input is positive, non-empty, sorted, etc., respect that.\n` +
    `- Within those limits, cover normal cases and edge cases (e.g. the smallest allowed input).\n` +
    `- Work out every expected value carefully from the docstring.\n` +
    `- For floats, use exact values or abs(${problem.entry_point}(...) - x) < 1e-6.\n` +
    `- Return only the asserts, in one \`\`\`python block.`
  );
}

export function buildTestGenMessages(problem: HumanEvalProblem, n: number): ChatMessage[] {
  return [
    { role: "system", content: SYSTEM_PROMPT },
    { role: "user", content: `${FEW_SHOT_FUNCTION}\nWrite 4 unit tests for \`add3\`. Rules: one assert per line, in one \`\`\`python block.` },
    { role: "assistant", content: FEW_SHOT_TESTS },
    { role: "user", content: userPrompt(problem, n) },
  ];
}

/**
 * Generates up to `maxTests` Python assert statements for the problem, e.g.
 * ["assert add(1, 2) == 3", ...], ready for runAssertions().
 */
export async function generateInternalTests(
  problem: HumanEvalProblem,
  llm: LlmClient,
  options: TestGenOptions,
): Promise<string[]> {
  const n = options.maxTests ?? DEFAULT_MAX_TESTS;
  const fromDocstring = options.useDocstringExamples === false ? [] : docstringTests(problem);

  let fromLlm: string[] = [];
  if (fromDocstring.length < n) {
    const reply = await llm.chat(buildTestGenMessages(problem, n), {
      temperature: options.temperature ?? 0,
      seed: options.seed,
      maxTokens: 768,
    });
    fromLlm = parseAssertLines(extractPythonCode(reply.content), problem.entry_point);
  }

  return dedupe([...fromDocstring, ...fromLlm].map(floatTolerance)).slice(0, n);
}

/**
 * `assert f(x) == 0.456` fails on floating-point noise (0.45600000000000307),
 * which would make the agent "fix" correct code. When the expected value is a
 * plain float literal, compare with a tolerance instead.
 */
export function floatTolerance(test: string): string {
  const m = /^assert (.+) == (-?\d+\.\d*(?:[eE][-+]?\d+)?)$/.exec(test);
  if (!m || m[1]!.includes("==")) return test;
  return `assert abs(${m[1]} - ${m[2]}) < 1e-6`;
}

/**
 * Keeps the lines that are a complete one-line assert calling `entryPoint`.
 * Lines with unbalanced brackets (an assert cut over several lines) are dropped.
 */
export function parseAssertLines(code: string, entryPoint: string): string[] {
  const call = new RegExp(`\\b${escapeRegExp(entryPoint)}\\s*\\(`);
  return code
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.startsWith("assert ") && call.test(line) && bracketsBalanced(line))
    .map(stripTrailingComment);
}

/**
 * Turns docstring doctests into asserts:
 *     >>> f([1, 2])
 *     3
 * becomes `assert f([1, 2]) == 3`. Only examples that call the entry point and
 * have a one-line expected value are used.
 */
export function docstringTests(problem: Pick<HumanEvalProblem, "prompt" | "entry_point">): string[] {
  const call = new RegExp(`\\b${escapeRegExp(problem.entry_point)}\\s*\\(`);
  const lines = problem.prompt.split("\n").map((l) => l.trim());
  const tests: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    if (!line.startsWith(">>>")) continue;
    const expr = line.slice(3).trim();
    const expected = lines[i + 1];
    if (!call.test(expr) || !bracketsBalanced(expr)) continue;
    if (expected === undefined || expected === "" || expected.startsWith(">>>") || expected.startsWith('"""')) continue;
    if (!bracketsBalanced(expected)) continue;
    tests.push(`assert ${expr} == ${expected}`);
  }
  return tests;
}

function bracketsBalanced(s: string): boolean {
  const pairs: Record<string, string> = { ")": "(", "]": "[", "}": "{" };
  const stack: string[] = [];
  let quote: string | null = null;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]!;
    if (quote) {
      if (ch === "\\") i++;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === "'" || ch === '"') quote = ch;
    else if (ch === "(" || ch === "[" || ch === "{") stack.push(ch);
    else if (ch in pairs) {
      if (stack.pop() !== pairs[ch]) return false;
    }
  }
  return stack.length === 0 && quote === null;
}

/** Removes a trailing `# comment` that is outside any string. */
function stripTrailingComment(line: string): string {
  let quote: string | null = null;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (quote) {
      if (ch === "\\") i++;
      else if (ch === quote) quote = null;
    } else if (ch === "'" || ch === '"') quote = ch;
    else if (ch === "#") return line.slice(0, i).trimEnd();
  }
  return line;
}

function dedupe(tests: string[]): string[] {
  const seen = new Set<string>();
  return tests.filter((t) => {
    const key = t.replace(/\s+/g, "");
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
