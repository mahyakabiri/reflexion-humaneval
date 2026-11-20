import assert from "node:assert/strict";
import { test } from "node:test";

import type { HumanEvalProblem } from "../data/humaneval.ts";
import { evaluateHumanEval, runAssertions, runPython } from "./pythonExecutor.ts";

const problem: HumanEvalProblem = {
  task_id: "Test/0",
  prompt: 'def add(a: int, b: int) -> int:\n    """Return a + b."""\n',
  entry_point: "add",
  canonical_solution: "    return a + b\n",
  test: "def check(candidate):\n    assert candidate(1, 2) == 3\n    assert candidate(-1, 1) == 0\n",
};

test("correct body passes the hidden tests", async () => {
  const r = await evaluateHumanEval(problem, "    return a + b\n");
  assert.equal(r.status, "passed");
});

test("a whole function (not just the body) also works", async () => {
  const r = await evaluateHumanEval(problem, "def add(a, b):\n    return a + b\n");
  assert.equal(r.status, "passed");
});

test("wrong code fails with the error line", async () => {
  const r = await evaluateHumanEval(problem, "    return a - b\n");
  assert.equal(r.status, "failed");
  assert.equal(r.error, "AssertionError");
});

test("infinite loop is killed by the timeout", async () => {
  const r = await runPython("while True:\n    pass\n", { timeoutMs: 500 });
  assert.equal(r.status, "timeout");
});

test("secrets from the parent environment are not passed to the code", async () => {
  process.env.LLM_API_KEY_TEST_SECRET = "s3cret";
  const r = await runPython("import os\nprint(os.environ.get('LLM_API_KEY_TEST_SECRET'))\n");
  assert.equal(r.stdout.trim(), "None");
});

test("runAssertions reports each test, with the actual value", async () => {
  const r = await runAssertions(problem, "    print('noise')\n    return a * b\n", [
    "assert add(2, 2) == 4",
    "assert add(1, 2) == 3",
    "assert add(1, 0) == 1 / 0",
  ]);
  assert.equal(r.allPassed, false);
  assert.equal(r.results[0]?.passed, true);
  assert.equal(r.results[1]?.passed, false);
  assert.equal(r.results[1]?.error, "AssertionError");
  assert.equal(r.results[1]?.actual, "2");
  assert.match(r.results[2]?.error ?? "", /ZeroDivisionError/);
});

test("runAssertions times out a single slow test but runs the others", async () => {
  const r = await runAssertions(
    problem,
    "    while a == 0:\n        pass\n    return a + b\n",
    ["assert add(0, 1) == 1", "assert add(1, 1) == 2"],
    { perTestTimeoutMs: 300 },
  );
  assert.equal(r.results[0]?.error, "Timeout");
  assert.equal(r.results[1]?.passed, true);
});

test("runAssertions reports a syntax error in the program", async () => {
  const r = await runAssertions(problem, "    return a +\n", ["assert add(1, 1) == 2"]);
  assert.equal(r.allPassed, false);
  assert.match(r.programError ?? "", /SyntaxError/);
});
