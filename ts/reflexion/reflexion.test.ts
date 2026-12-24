import assert from "node:assert/strict";
import { test } from "node:test";
import type { HumanEvalProblem } from "../data/humaneval.ts";
import type { AssertionsRunResult } from "../exec/pythonExecutor.ts";
import type { ChatMessage, LlmClient } from "../llm/client.ts";
import { buildActorMessages } from "./actor.ts";
import { formatFeedback, internalScore } from "./evaluator.ts";
import type { ReflexionTrace } from "./loop.ts";
import { reflexionBestStrategy, reflexionStrategy, reflexionTmbwStrategy } from "./loop.ts";
import { ReflexionMemory } from "./memory.ts";
import { stripCode, TESTS_MAY_BE_WRONG_NOTE } from "./selfReflect.ts";

const problem: HumanEvalProblem = {
  task_id: "Test/0",
  entry_point: "add",
  prompt: 'def add(a: int, b: int) -> int:\n    """Add two numbers.\n    >>> add(1, 2)\n    3\n    """\n',
  canonical_solution: "SHOULD NOT BE USED",
  test: "SHOULD NOT BE USED",
};

/** Fake LLM that answers by role, decided from the system prompt. */
function scriptedLlm(script: { tests: string; actor: string[]; reflection: string }) {
  const calls: string[] = [];
  let actorCall = 0;
  const llm = {
    async chat(messages: ChatMessage[]) {
      const system = messages[0]?.content ?? "";
      const all = messages.map((m) => m.content).join("\n");
      assert.ok(!all.includes("SHOULD NOT BE USED"), "hidden tests leaked into a prompt");
      let content: string;
      if (system.includes("writes unit tests")) {
        calls.push("testgen");
        content = script.tests;
      } else if (system.includes("few sentences")) {
        calls.push("reflect");
        content = script.reflection;
      } else {
        calls.push("actor");
        content = script.actor[Math.min(actorCall++, script.actor.length - 1)]!;
      }
      return { content, promptTokens: 0, completionTokens: 0, latencyMs: 0 };
    },
  };
  return { llm: llm as unknown as LlmClient, calls };
}

const ctxFor = (llm: LlmClient, maxIterations = 3, temperature = 0) => ({ llm, seed: 0, maxIterations, temperature, log: () => {} });

// ---- memory ---------------------------------------------------------------

test("memory keeps only the last `capacity` reflections", () => {
  const m = new ReflexionMemory(2);
  m.add("a");
  m.add("  ");
  m.add("b");
  m.add("c");
  assert.deepEqual(m.getReflections(), ["b", "c"]);
  assert.throws(() => new ReflexionMemory(0));
});

// ---- evaluator ------------------------------------------------------------

const run = (over: Partial<AssertionsRunResult>): AssertionsRunResult => ({
  allPassed: false,
  results: [],
  timedOut: false,
  durationMs: 1,
  ...over,
});

test("feedback lists passed and failed tests with the actual output", () => {
  const r = run({
    results: [
      { test: "assert add(1, 2) == 3", passed: true },
      { test: "assert add(0, 0) == 0", passed: false, error: "AssertionError", actual: "1" },
      { test: "assert add(1, 0) == 1", passed: false, error: "TypeError: bad" },
    ],
  });
  assert.equal(
    formatFeedback(r),
    "Tests passed:\nassert add(1, 2) == 3\n\nTests failed:\nassert add(0, 0) == 0 # output: 1\nassert add(1, 0) == 1 # error: TypeError: bad",
  );
  assert.equal(internalScore(r), 1 / 3);
});

test("feedback reports a program that does not run", () => {
  assert.match(formatFeedback(run({ programError: "SyntaxError: invalid syntax" })), /failed to run: SyntaxError/);
});

// ---- actor / reflection ---------------------------------------------------

test("retry prompt contains previous code, feedback and reflections", () => {
  const msgs = buildActorMessages({
    problem,
    previousCode: "def add(a, b): return a - b",
    feedback: "Tests failed: ...",
    reflections: ["I subtracted instead of adding."],
    seed: 0,
  });
  const user = msgs[1]!.content;
  assert.ok(user.includes("return a - b") && user.includes("Tests failed") && user.includes("1. I subtracted"));
});

test("reflection text has code blocks removed", () => {
  assert.equal(stripCode("The sign is wrong.\n```python\ndef add(a,b): return a+b\n```\nUse +."), "The sign is wrong.\n\nUse +.");
});

// ---- loop (runs real Python through runAssertions) -------------------------

test("loop: wrong first attempt -> reflect -> fixed second attempt", async () => {
  const { llm, calls } = scriptedLlm({
    tests: "```python\nassert add(2, 2) == 4\n```",
    actor: ["```python\ndef add(a, b):\n    return a - b\n```", "```python\ndef add(a, b):\n    return a + b\n```"],
    reflection: "I subtracted instead of adding; use a + b.",
  });
  const result = await reflexionStrategy.solve(problem, ctxFor(llm, 3));
  const trace = result.trace as ReflexionTrace;

  assert.equal(result.iterations, 2);
  assert.match(result.code, /return a \+ b/);
  assert.equal(trace.stop_reason, "passed_internal");
  assert.equal(trace.trials[0]!.reflection, "I subtracted instead of adding; use a + b.");
  assert.equal(trace.trials[1]!.internal_passed, 2);
  assert.deepEqual(calls, ["testgen", "actor", "reflect", "actor"]);
});

test("loop: stops after maxIterations when it never passes", async () => {
  const { llm, calls } = scriptedLlm({
    tests: "```python\nassert add(2, 2) == 4\n```",
    actor: ["```python\ndef add(a, b):\n    return 0\n```"],
    reflection: "Still wrong.",
  });
  const result = await reflexionStrategy.solve(problem, ctxFor(llm, 2));
  const trace = result.trace as ReflexionTrace;
  assert.equal(result.iterations, 2);
  assert.equal(trace.stop_reason, "max_iterations");
  assert.deepEqual(calls, ["testgen", "actor", "reflect", "actor"]);
});

test("reflexion-best returns the best-scoring attempt, reflexion returns the last", async () => {
  const script = {
    tests: "```python\nassert add(2, 2) == 4\n```",
    // trial 1 passes the docstring test add(1, 2) == 3 (1/2), trial 2 passes none (0/2)
    actor: ["```python\ndef add(a, b):\n    return 3\n```", "```python\ndef add(a, b):\n    return 0\n```"],
    reflection: "Wrong.",
  };
  const last = await reflexionStrategy.solve(problem, ctxFor(scriptedLlm(script).llm, 2));
  const best = await reflexionBestStrategy.solve(problem, ctxFor(scriptedLlm(script).llm, 2));
  assert.match(last.code, /return 0/);
  assert.match(best.code, /return 3/);
  assert.equal((best.trace as ReflexionTrace).best_trial, 1);
});

test("every LLM call of the loop uses ctx.temperature", async () => {
  const temps: (number | undefined)[] = [];
  const replies = ["```python\nassert add(2, 2) == 4\n```", "```python\ndef add(a, b):\n    return 0\n```", "Wrong.", "```python\ndef add(a, b):\n    return a + b\n```"];
  let i = 0;
  const llm = {
    async chat(_messages: ChatMessage[], options: { temperature?: number } = {}) {
      temps.push(options.temperature);
      return { content: replies[Math.min(i++, replies.length - 1)]!, promptTokens: 0, completionTokens: 0, latencyMs: 0 };
    },
  } as unknown as LlmClient;
  await reflexionStrategy.solve(problem, ctxFor(llm, 2, 0.2));
  assert.deepEqual(temps, [0.2, 0.2, 0.2, 0.2]); // testgen, actor, reflect, actor
});

test("reflexion-tmbw adds the 'a test may be wrong' note to the reflection prompt only", async () => {
  const systems: string[] = [];
  const replies = ["```python\nassert add(2, 2) == 4\n```", "```python\ndef add(a, b):\n    return 0\n```", "Wrong.", "```python\ndef add(a, b):\n    return a + b\n```"];
  const fake = () => {
    let i = 0;
    return {
      async chat(messages: ChatMessage[]) {
        systems.push(messages[0]?.content ?? "");
        return { content: replies[Math.min(i++, replies.length - 1)]!, promptTokens: 0, completionTokens: 0, latencyMs: 0 };
      },
    } as unknown as LlmClient;
  };
  await reflexionStrategy.solve(problem, ctxFor(fake(), 2));
  const plain = systems.splice(0);
  await reflexionTmbwStrategy.solve(problem, ctxFor(fake(), 2));
  const tmbw = systems.splice(0);
  const note = TESTS_MAY_BE_WRONG_NOTE.trim();
  assert.equal(plain.filter((x) => x.includes(note)).length, 0);
  assert.equal(tmbw.filter((x) => x.includes(note)).length, 1); // only the reflection call
  assert.equal(reflexionTmbwStrategy.name, "reflexion-tmbw");
});
