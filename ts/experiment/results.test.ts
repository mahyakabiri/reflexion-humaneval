import assert from "node:assert/strict";
import { test } from "node:test";

import { seedGroupKey } from "./results.ts";

test("seedGroupKey groups seeds of one configuration only", () => {
  assert.equal(seedGroupKey("reflexion_qwen2.5-coder-7b_seed1_t0.2"), "reflexion_qwen2.5-coder-7b_t0.2");
  assert.equal(seedGroupKey("reflexion_qwen2.5-coder-7b_seed2_t0.2"), "reflexion_qwen2.5-coder-7b_t0.2");
  assert.equal(seedGroupKey("reflexion_qwen2.5-coder-7b_seed0_full"), "reflexion_qwen2.5-coder-7b_full");
  assert.equal(seedGroupKey("baseline_qwen2.5-coder-7b_seed0"), "baseline_qwen2.5-coder-7b");
  // temperature-0 "full" run and t0.2 runs never share a key
  assert.notEqual(seedGroupKey("baseline_m_seed0_full"), seedGroupKey("baseline_m_seed0_t0.2"));
});
