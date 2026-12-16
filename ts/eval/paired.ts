/**
 * Paired comparison of two runs on the same problems (e.g. baseline vs
 * Reflexion at temperature 0, where repeating a run with another seed gives
 * the same result, so mean ± std over seeds is not informative).
 *
 * - Exact McNemar test: only the discordant problems count (solved by one run
 *   but not the other). Under H0 they split 50/50, so the two-sided p-value is
 *   a binomial tail.
 * - Paired bootstrap: resample problems with replacement and recompute the
 *   pass@1 difference; the 2.5% / 97.5% percentiles give a 95% CI. A fixed RNG
 *   seed makes the interval reproducible.
 */

export interface PairedOutcome {
  /** Did run A pass this problem? */
  a: boolean;
  /** Did run B pass this problem? */
  b: boolean;
}

export interface McNemarResult {
  /** Problems only A solves. */
  onlyA: number;
  /** Problems only B solves. */
  onlyB: number;
  /** Two-sided exact p-value. */
  p: number;
}

/** Exact (binomial) McNemar test on the discordant pairs. */
export function mcnemarExact(onlyA: number, onlyB: number): McNemarResult {
  const n = onlyA + onlyB;
  if (n === 0) return { onlyA, onlyB, p: 1 };
  const k = Math.min(onlyA, onlyB);
  let tail = 0;
  for (let i = 0; i <= k; i++) tail += binomial(n, i);
  return { onlyA, onlyB, p: Math.min(1, (2 * tail) / 2 ** n) };
}

export interface BootstrapResult {
  /** Observed difference pass@1(B) - pass@1(A). */
  diff: number;
  lo: number;
  hi: number;
  iterations: number;
}

/** 95% paired-bootstrap CI for pass@1(B) - pass@1(A). */
export function bootstrapDiffCI(pairs: readonly PairedOutcome[], iterations = 10_000, seed = 0): BootstrapResult {
  const n = pairs.length;
  const d = pairs.map((p) => Number(p.b) - Number(p.a));
  const diff = n === 0 ? 0 : d.reduce((x, y) => x + y, 0) / n;
  if (n === 0) return { diff, lo: 0, hi: 0, iterations };

  const rand = mulberry32(seed);
  const samples = new Float64Array(iterations);
  for (let it = 0; it < iterations; it++) {
    let sum = 0;
    for (let i = 0; i < n; i++) sum += d[Math.floor(rand() * n)]!;
    samples[it] = sum / n;
  }
  samples.sort();
  return {
    diff,
    lo: samples[Math.floor(0.025 * iterations)]!,
    hi: samples[Math.min(iterations - 1, Math.floor(0.975 * iterations))]!,
    iterations,
  };
}

/** Pairs two runs' per-problem results by task_id (only tasks present in both). */
export function pairByTask(
  a: readonly { task_id: string; passed: boolean }[],
  b: readonly { task_id: string; passed: boolean }[],
): { taskIds: string[]; pairs: PairedOutcome[] } {
  const bMap = new Map(b.map((r) => [r.task_id, r.passed]));
  const taskIds: string[] = [];
  const pairs: PairedOutcome[] = [];
  for (const r of a) {
    const other = bMap.get(r.task_id);
    if (other === undefined) continue;
    taskIds.push(r.task_id);
    pairs.push({ a: r.passed, b: other });
  }
  return { taskIds, pairs };
}

function binomial(n: number, k: number): number {
  let r = 1;
  for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
  return r;
}

/** Small deterministic PRNG (returns floats in [0, 1)). */
function mulberry32(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
