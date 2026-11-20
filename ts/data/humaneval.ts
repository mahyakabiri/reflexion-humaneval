/**
 * HumanEval loader.
 *
 * Source: the original OpenAI release (164 problems), the same data as the
 * Hugging Face dataset `openai_humaneval`. It is downloaded once and cached
 * as plain JSONL in data/HumanEval.jsonl (ignored by git).
 */
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { gunzipSync } from "node:zlib";

export const HUMANEVAL_URL =
  "https://raw.githubusercontent.com/openai/human-eval/master/data/HumanEval.jsonl.gz";
export const DEFAULT_DATA_PATH = "data/HumanEval.jsonl";

/** One HumanEval problem. Field names follow the dataset. */
export interface HumanEvalProblem {
  /** e.g. "HumanEval/0" */
  task_id: string;
  /** Function signature + docstring the model has to complete. */
  prompt: string;
  /** Name of the function under test. */
  entry_point: string;
  /** Reference solution body. Never show it to the model. */
  canonical_solution: string;
  /** Hidden test: defines `check(candidate)`. Only for final evaluation. */
  test: string;
}

/** Downloads HumanEval if it is not cached yet. Returns the local path. */
export async function ensureHumanEval(path = DEFAULT_DATA_PATH): Promise<string> {
  if (existsSync(path)) return path;

  const res = await fetch(HUMANEVAL_URL);
  if (!res.ok) {
    throw new Error(`Download failed: HTTP ${res.status} from ${HUMANEVAL_URL}`);
  }
  const jsonl = gunzipSync(Buffer.from(await res.arrayBuffer())).toString("utf8");
  const problems = parseJsonl(jsonl);
  if (problems.length !== 164) {
    throw new Error(`Expected 164 problems, got ${problems.length}`);
  }
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, jsonl);
  return path;
}

/** Loads the problems from the local JSONL file (downloading it first if needed). */
export async function loadHumanEval(path = DEFAULT_DATA_PATH): Promise<HumanEvalProblem[]> {
  await ensureHumanEval(path);
  return parseJsonl(await readFile(path, "utf8"));
}

export function parseJsonl(text: string): HumanEvalProblem[] {
  return text
    .split("\n")
    .filter((line) => line.trim() !== "")
    .map((line, i) => {
      const row = JSON.parse(line) as Partial<HumanEvalProblem>;
      for (const key of ["task_id", "prompt", "entry_point", "canonical_solution", "test"] as const) {
        if (typeof row[key] !== "string") {
          throw new Error(`Line ${i + 1}: field "${key}" is missing or not a string`);
        }
      }
      return row as HumanEvalProblem;
    });
}

/** Picks a subset: `--limit 10` for quick runs, or explicit task ids. */
export function selectProblems(
  problems: HumanEvalProblem[],
  opts: { limit?: number; taskIds?: string[] } = {},
): HumanEvalProblem[] {
  let selected = problems;
  if (opts.taskIds && opts.taskIds.length > 0) {
    const wanted = new Set(opts.taskIds);
    selected = selected.filter((p) => wanted.has(p.task_id));
  }
  if (opts.limit !== undefined) {
    selected = selected.slice(0, opts.limit);
  }
  return selected;
}
