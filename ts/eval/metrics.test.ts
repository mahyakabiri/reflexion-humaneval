import assert from "node:assert/strict";
import { test } from "node:test";

import { meanStd, passAt1, passAtK } from "./metrics.ts";

test("passAt1 is the fraction passed", () => {
  assert.equal(passAt1([{ passed: true }, { passed: false }, { passed: true }, { passed: true }]), 0.75);
  assert.equal(passAt1([]), 0);
});

test("passAtK matches the closed form", () => {
  assert.equal(passAtK(1, 1, 1), 1);
  assert.equal(passAtK(1, 0, 1), 0);
  assert.ok(Math.abs(passAtK(10, 3, 1) - 0.3) < 1e-12);
  // 1 - C(7,2)/C(10,2) = 1 - 21/45
  assert.ok(Math.abs(passAtK(10, 3, 2) - (1 - 21 / 45)) < 1e-12);
});

test("meanStd uses the sample standard deviation", () => {
  const r = meanStd([0.6, 0.7, 0.8]);
  assert.ok(Math.abs(r.mean - 0.7) < 1e-12);
  assert.ok(Math.abs(r.std - 0.1) < 1e-12);
  assert.deepEqual(meanStd([0.5]), { mean: 0.5, std: 0, n: 1 });
});
