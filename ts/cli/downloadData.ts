/** Downloads HumanEval into data/HumanEval.jsonl (once). */
import { loadHumanEval } from "../data/humaneval.ts";

const problems = await loadHumanEval();
console.log(`HumanEval ready: ${problems.length} problems in data/HumanEval.jsonl`);
console.log(`First task: ${problems[0]?.task_id} (entry point: ${problems[0]?.entry_point})`);
