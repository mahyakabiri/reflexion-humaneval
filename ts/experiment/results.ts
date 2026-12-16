/**
 * Saving and loading experiment results.
 *
 * Layout of one run:
 *   results/<run-id>/config.json    settings of the run
 *   results/<run-id>/results.jsonl  one line per problem (ignored by git, can be large)
 *   results/<run-id>/summary.json   pass@1 and totals (small, can be committed)
 *
 * results.jsonl is appended after every problem, so an interrupted run can be
 * resumed: problems already in the file are skipped.
 */
import { existsSync } from "node:fs";
import { appendFile, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

import type { ExecStatus } from "../exec/pythonExecutor.ts";

export interface ProblemRecord {
  task_id: string;
  strategy: string;
  model: string;
  seed: number;
  /** Did the final code pass the hidden HumanEval tests? */
  passed: boolean;
  exec_status: ExecStatus | "not_run";
  exec_error?: string;
  code: string;
  iterations: number;
  trace?: unknown;
  /** Set when the strategy itself crashed (e.g. LLM unreachable). */
  solve_error?: string;
  solve_ms: number;
  eval_ms: number;
  llm_calls: number;
  prompt_tokens: number;
  completion_tokens: number;
  finished_at: string;
}

export interface RunConfig {
  run_id: string;
  strategy: string;
  model: string;
  llm_base_url: string;
  seed: number;
  max_iterations: number;
  /** Absent in runs made before the option existed (they used 0). */
  temperature?: number;
  exec_timeout_ms: number;
  num_problems: number;
  task_ids?: string[];
  started_at: string;
}

export interface RunSummary {
  run_id: string;
  strategy: string;
  model: string;
  seed: number;
  num_problems: number;
  num_passed: number;
  pass_at_1: number;
  /** Problems where the strategy crashed (counted as failed). */
  num_solve_errors: number;
  mean_iterations: number;
  llm_calls: number;
  prompt_tokens: number;
  completion_tokens: number;
  total_solve_ms: number;
  updated_at: string;
}

export class RunStore {
  readonly dir: string;

  constructor(
    readonly runId: string,
    resultsRoot = "results",
  ) {
    this.dir = join(resultsRoot, runId);
  }

  private get resultsPath(): string {
    return join(this.dir, "results.jsonl");
  }

  async init(config: RunConfig): Promise<void> {
    await mkdir(this.dir, { recursive: true });
    const configPath = join(this.dir, "config.json");
    if (!existsSync(configPath)) {
      await writeFile(configPath, JSON.stringify(config, null, 2) + "\n");
    }
  }

  async loadRecords(): Promise<ProblemRecord[]> {
    if (!existsSync(this.resultsPath)) return [];
    const text = await readFile(this.resultsPath, "utf8");
    return text
      .split("\n")
      .filter((l) => l.trim() !== "")
      .map((l) => JSON.parse(l) as ProblemRecord);
  }

  async append(record: ProblemRecord): Promise<void> {
    await appendFile(this.resultsPath, JSON.stringify(record) + "\n");
  }

  async writeSummary(summary: RunSummary): Promise<void> {
    await writeFile(join(this.dir, "summary.json"), JSON.stringify(summary, null, 2) + "\n");
  }
}

/** Reads every results/<run>/summary.json, e.g. to compare seeds. */
export async function loadAllSummaries(resultsRoot = "results"): Promise<RunSummary[]> {
  if (!existsSync(resultsRoot)) return [];
  const entries = await readdir(resultsRoot, { withFileTypes: true });
  const summaries: RunSummary[] = [];
  for (const entry of entries) {
    const path = join(resultsRoot, entry.name, "summary.json");
    if (entry.isDirectory() && existsSync(path)) {
      summaries.push(JSON.parse(await readFile(path, "utf8")) as RunSummary);
    }
  }
  return summaries;
}

/**
 * Key that groups the seeds of ONE configuration: the run id without its
 * "_seed<n>" part, e.g. "reflexion_m_seed1_t0.2" -> "reflexion_m_t0.2".
 * Runs that differ in temperature or run name (which are in the id) never
 * end up in the same mean ± std.
 */
export function seedGroupKey(runId: string): string {
  return runId.replace(/_seed\d+(?=_|$)/, "");
}

/** Reads results/<run>/config.json, or undefined if it is missing. */
export async function loadRunConfig(runId: string, resultsRoot = "results"): Promise<RunConfig | undefined> {
  const path = join(resultsRoot, runId, "config.json");
  if (!existsSync(path)) return undefined;
  return JSON.parse(await readFile(path, "utf8")) as RunConfig;
}

/** "qwen2.5-coder:7b" -> "qwen2.5-coder-7b", safe for folder names. */
export function slug(s: string): string {
  return s.replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "");
}
