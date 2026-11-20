import assert from "node:assert/strict";
import { test } from "node:test";

import { parseJsonl, selectProblems } from "./humaneval.ts";

const row = (id: number) =>
  JSON.stringify({ task_id: `HumanEval/${id}`, prompt: "p", entry_point: "f", canonical_solution: "c", test: "t" });

test("parses JSONL and skips blank lines", () => {
  const problems = parseJsonl(`${row(0)}\n\n${row(1)}\n`);
  assert.deepEqual(
    problems.map((p) => p.task_id),
    ["HumanEval/0", "HumanEval/1"],
  );
});

test("rejects rows with missing fields", () => {
  assert.throws(() => parseJsonl(JSON.stringify({ task_id: "x" })), /field "prompt"/);
});

test("selects by limit and task ids", () => {
  const problems = parseJsonl([0, 1, 2, 3].map(row).join("\n"));
  assert.equal(selectProblems(problems, { limit: 2 }).length, 2);
  assert.deepEqual(
    selectProblems(problems, { taskIds: ["HumanEval/3", "HumanEval/1"] }).map((p) => p.task_id),
    ["HumanEval/1", "HumanEval/3"],
  );
});
