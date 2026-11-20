/**
 * Evaluation metrics.
 *
 * The Reflexion paper reports pass@1 on HumanEval: each problem gets ONE final
 * answer, which is checked against the hidden tests; pass@1 is the fraction
 * of problems that pass. With one sample per problem, pass@1 is just the mean.
 */

/**
 * Unbiased pass@k estimator from Chen et al. (2021), "Evaluating Large
 * Language Models Trained on Code": 1 - C(n-c, k) / C(n, k), computed in a
 * numerically stable way.
 *
 * @param n samples generated for a problem
 * @param c samples that passed
 * @param k the k in pass@k
 */
export function passAtK(n: number, c: number, k: number): number {
  if (k > n) throw new Error(`k (${k}) must be <= n (${n})`);
  if (n - c < k) return 1;
  let prodFail = 1;
  for (let i = n - c + 1; i <= n; i++) {
    prodFail *= 1 - k / i;
  }
  return 1 - prodFail;
}

/** pass@1 with one final answer per problem: passed / total. */
export function passAt1(results: readonly { passed: boolean }[]): number {
  if (results.length === 0) return 0;
  return results.filter((r) => r.passed).length / results.length;
}

export interface MeanStd {
  mean: number;
  /** Sample standard deviation (n - 1). 0 when there is only one value. */
  std: number;
  n: number;
}

/** Mean and standard deviation, e.g. of pass@1 over 3 seeds. */
export function meanStd(values: readonly number[]): MeanStd {
  const n = values.length;
  if (n === 0) return { mean: 0, std: 0, n: 0 };
  const mean = values.reduce((a, b) => a + b, 0) / n;
  if (n === 1) return { mean, std: 0, n };
  const variance = values.reduce((acc, v) => acc + (v - mean) ** 2, 0) / (n - 1);
  return { mean, std: Math.sqrt(variance), n };
}
