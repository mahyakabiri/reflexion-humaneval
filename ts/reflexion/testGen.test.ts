import assert from "node:assert/strict";
import { test } from "node:test";
import type { HumanEvalProblem } from "../data/humaneval.ts";
import type { LlmClient } from "../llm/client.ts";
import { docstringTests, floatTolerance, generateInternalTests, parseAssertLines } from "./testGen.ts";

const problem: HumanEvalProblem = {
  task_id: "Test/0",
  entry_point: "add",
  prompt: `def add(a: int, b: int) -> int:
    """Add two numbers.
    >>> add(1, 2)
    3
    >>> add(-1, 1)
    0
    """
`,
  canonical_solution: "",
  test: "",
};

function fakeLlm(reply: string): LlmClient & { calls: number } {
  const llm = {
    calls: 0,
    async chat() {
      llm.calls++;
      return { content: reply, promptTokens: 0, completionTokens: 0, latencyMs: 0 };
    },
  };
  return llm as unknown as LlmClient & { calls: number };
}

test("turns docstring doctests into asserts", () => {
  assert.deepEqual(docstringTests(problem), ["assert add(1, 2) == 3", "assert add(-1, 1) == 0"]);
});

test("keeps only one-line asserts that call the entry point", () => {
  const code = [
    "assert add(2, 2) == 4  # simple",
    "assert candidate(1, 1) == 2",
    "assert add(",
    "    1, 2) == 3",
    "print(add(1, 1))",
    "assert add(0, 0) == 0",
  ].join("\n");
  assert.deepEqual(parseAssertLines(code, "add"), ["assert add(2, 2) == 4", "assert add(0, 0) == 0"]);
});

test("docstring tests come first, duplicates removed, cut to maxTests", async () => {
  const llm = fakeLlm("```python\nassert add(1,2) == 3\nassert add(5, 5) == 10\nassert add(0, 7) == 7\n```");
  const tests = await generateInternalTests(problem, llm, { seed: 0, maxTests: 3 });
  assert.deepEqual(tests, ["assert add(1, 2) == 3", "assert add(-1, 1) == 0", "assert add(5, 5) == 10"]);
  assert.equal(llm.calls, 1);
});

test("skips the LLM call when the docstring already gives enough tests", async () => {
  const llm = fakeLlm("");
  const tests = await generateInternalTests(problem, llm, { seed: 0, maxTests: 2 });
  assert.equal(tests.length, 2);
  assert.equal(llm.calls, 0);
});

test("float expected values are compared with a tolerance", () => {
  assert.equal(floatTolerance("assert f(1.001) == 0.001"), "assert abs(f(1.001) - 0.001) < 1e-6");
  assert.equal(floatTolerance("assert f(2) == 3"), "assert f(2) == 3");
  assert.equal(floatTolerance("assert f([1.0]) == [0.5]"), "assert f([1.0]) == [0.5]");
});

test("useDocstringExamples: false uses only LLM tests", async () => {
  const llm = fakeLlm("```python\nassert add(5, 5) == 10\n```");
  const tests = await generateInternalTests(problem, llm, { seed: 0, useDocstringExamples: false });
  assert.deepEqual(tests, ["assert add(5, 5) == 10"]);
});
