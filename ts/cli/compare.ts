/**
 * Paired comparison of two runs on the same problems.
 *
 *   npm run compare -- <runA> <runB>
 *   npm run compare -- baseline_qwen2.5-coder-7b_seed0_full reflexion_qwen2.5-coder-7b_seed0_full
 *
 * <run> is a folder name under results/ (or a path). Prints pass@1 of both,
 * the problems where they differ, the exact McNemar p-value and a 95% paired
 * bootstrap CI for pass@1(B) - pass@1(A) (10 000 resamples, fixed seed 0).
 */
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { bootstrapDiffCI, mcnemarExact, pairByTask } from "../eval/paired.ts";

const [runA, runB] = process.argv.slice(2).filter((a) => a !== "--");
if (!runA || !runB) {
  console.error("Usage: npm run compare -- <runA> <runB>   (folder names under results/)");
  process.exit(1);
}

async function load(run: string): Promise<{ task_id: string; passed: boolean }[]> {
  const dir = existsSync(run) ? run : join("results", run);
  const file = join(dir, "results.jsonl");
  if (!existsSync(file)) throw new Error(`No results.jsonl in ${dir}`);
  return (await readFile(file, "utf8"))
    .split("\n")
    .filter((l) => l.trim() !== "")
    .map((l) => JSON.parse(l) as { task_id: string; passed: boolean });
}

const { taskIds, pairs } = pairByTask(await load(runA), await load(runB));
const n = pairs.length;
const passA = pairs.filter((p) => p.a).length;
const passB = pairs.filter((p) => p.b).length;
const onlyA = taskIds.filter((_, i) => pairs[i]!.a && !pairs[i]!.b);
const onlyB = taskIds.filter((_, i) => !pairs[i]!.a && pairs[i]!.b);
const pct = (x: number) => `${(x * 100).toFixed(1)}%`;

console.log(`Paired over ${n} common problems`);
console.log(`  A ${runA}: pass@1 ${pct(passA / n)} (${passA}/${n})`);
console.log(`  B ${runB}: pass@1 ${pct(passB / n)} (${passB}/${n})`);
console.log(`  only A passes (${onlyA.length}): ${onlyA.join(", ") || "-"}`);
console.log(`  only B passes (${onlyB.length}): ${onlyB.join(", ") || "-"}`);

const mc = mcnemarExact(onlyA.length, onlyB.length);
const ci = bootstrapDiffCI(pairs, 10_000, 0);
const pts = (x: number) => `${x >= 0 ? "+" : ""}${(x * 100).toFixed(1)}`;
console.log(`  exact McNemar p = ${mc.p.toFixed(3)}`);
console.log(`  B - A = ${pts(ci.diff)} pts, 95% bootstrap CI [${pts(ci.lo)}, ${pts(ci.hi)}] pts`);
