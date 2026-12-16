import assert from "node:assert/strict";
import { test } from "node:test";

import { bootstrapDiffCI, mcnemarExact, pairByTask } from "./paired.ts";

test("exact McNemar matches the binomial tail", () => {
  // 7 vs 3 discordant: 2 * (1 + 10 + 45 + 120) / 1024
  assert.ok(Math.abs(mcnemarExact(3, 7).p - (2 * 176) / 1024) < 1e-12);
  assert.equal(mcnemarExact(5, 5).p, 1);
  assert.equal(mcnemarExact(0, 0).p, 1);
  // 0 vs 10: 2 / 1024
  assert.ok(Math.abs(mcnemarExact(0, 10).p - 2 / 1024) < 1e-12);
});

test("bootstrap CI contains the observed difference and is reproducible", () => {
  const pairs = [
    ...Array.from({ length: 140 }, () => ({ a: true, b: true })),
    ...Array.from({ length: 7 }, () => ({ a: false, b: true })),
    ...Array.from({ length: 3 }, () => ({ a: true, b: false })),
    ...Array.from({ length: 14 }, () => ({ a: false, b: false })),
  ];
  const r1 = bootstrapDiffCI(pairs, 2000, 0);
  const r2 = bootstrapDiffCI(pairs, 2000, 0);
  assert.deepEqual(r1, r2);
  assert.ok(Math.abs(r1.diff - 4 / 164) < 1e-12);
  assert.ok(r1.lo <= r1.diff && r1.diff <= r1.hi);
  assert.ok(r1.lo < 0 && r1.hi > 0);
});

test("pairByTask keeps only tasks present in both runs", () => {
  const { taskIds, pairs } = pairByTask(
    [
      { task_id: "T/0", passed: true },
      { task_id: "T/1", passed: false },
    ],
    [{ task_id: "T/1", passed: true }],
  );
  assert.deepEqual(taskIds, ["T/1"]);
  assert.deepEqual(pairs, [{ a: false, b: true }]);
});
