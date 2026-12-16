# Reflexion on HumanEval: a reproduction

CMP5103 (Artificial Intelligence) semester project, Bahçeşehir University.
Reproduction of *Reflexion: Language Agents with Verbal Reinforcement Learning* (Shinn et al., 2023) on the HumanEval code generation benchmark, with a local 7B model (`qwen2.5-coder:7b`).

**Report:** [`docs/index.html`](docs/index.html) (published with GitHub Pages).

## Results in short

pass@1 on all 164 HumanEval problems:

| | Baseline | Reflexion (return last, as in the paper) | Reflexion (return best attempt) |
|---|---|---|---|
| Temperature 0 (1 run) | 88.4% | 90.9% | 92.7% (McNemar p = 0.039 vs baseline) |
| Temperature 0.2 (seeds 0, 1, 2) | 88.2 ± 0.4% | 88.2 ± 1.8% | 90.7 ± 0.9% (computed from the saved traces) |

See the report for the method, the analysis and the limitations.

## Requirements

- **Docker Desktop** (the code and the generated Python run inside a container).
- **Ollama** on the host machine with the model (about 4.7 GB):
  ```bash
  brew install ollama          # macOS; for Windows/Linux see https://ollama.com/download
  ollama pull qwen2.5-coder:7b
  ```
  Ollama must be running (`ollama serve`, or the Ollama app) while experiments run. The container reaches it at `http://host.docker.internal:11434`.
- About 7 GB of free disk space (Docker image about 1 GB, model about 4.7 GB, results a few MB).

Alternatives to Ollama on the host are listed in `.env.example`: Ollama inside Docker (`docker compose --profile local-llm up -d`, CPU only, slow on macOS) or a hosted OpenAI-compatible API (set `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL`).

## Setup and quick check (about 5 minutes)

```bash
cp .env.example .env                                  # default: Ollama on the host
docker compose build
docker compose run --rm app npm test                  # unit tests (no LLM needed)
docker compose run --rm app npm run check-llm         # is the LLM reachable?
docker compose run --rm app npm run download-data     # HumanEval -> data/HumanEval.jsonl
docker compose run --rm app npm run experiment -- --strategy baseline --limit 3 --run-name try
docker compose run --rm app npm run experiment -- --strategy reflexion --limit 3 --max-iters 3 --run-name try
```

`check-llm` should print something like `LLM (qwen2.5-coder:7b @ http://host.docker.internal:11434/v1) says: Ok`.

## Reproducing every result in the report

Run times are for an Apple M1 Pro (Ollama on the Metal GPU). Run one experiment at a time.

```bash
# Temperature 0 (deterministic; repeating with another seed gives identical output)
docker compose run --rm app npm run experiment -- --strategy baseline       --seeds 0 --run-name full                 # ~12 min
docker compose run --rm app npm run experiment -- --strategy reflexion      --seeds 0 --max-iters 3 --run-name full   # ~55 min
docker compose run --rm app npm run experiment -- --strategy reflexion-best --seeds 0 --max-iters 3 --run-name best   # ~55 min

# Temperature 0.2, three seeds ("_t0.2" is added to the folder names automatically)
docker compose run --rm app npm run experiment -- --strategy baseline  --seeds 0,1,2 --temperature 0.2                # ~35 min
docker compose run --rm app npm run experiment -- --strategy reflexion --seeds 0,1,2 --max-iters 3 --temperature 0.2  # ~2.5 h

# Tables and statistics
docker compose run --rm app npm run summarize         # every run; mean ± std over seeds per configuration
docker compose run --rm app npm run compare -- baseline_qwen2.5-coder-7b_seed0_full reflexion_qwen2.5-coder-7b_seed0_full
```

`compare` prints both pass@1 values, the problems where the two runs differ, the exact McNemar p-value and a 95% paired bootstrap confidence interval.

The "return best" numbers at temperature 0.2 in the report were computed from the traces of the `reflexion` runs (each trial's code is saved, and which attempt is returned does not change the trajectory). Running `--strategy reflexion-best --seeds 0,1,2 --max-iters 3 --temperature 0.2` produces them as separate runs.

Interrupted runs resume where they stopped: run the same command again.

### Experiment options

| Option | Meaning | Default |
|---|---|---|
| `--strategy` | `baseline`, `reflexion` (returns the last attempt, as in the paper) or `reflexion-best` (returns the attempt with the best internal test score) | `baseline` |
| `--seeds` | comma-separated, one run per seed | `SEED` from `.env`, else 0 |
| `--max-iters` | maximum Reflexion trials per problem | 5 (the report uses 3) |
| `--temperature` | sampling temperature for every LLM call | 0 |
| `--limit` / `--tasks` | only the first n problems / only these task ids | all 164 |
| `--run-name` | suffix for the results folder | none |

## Results folder

Each run writes `results/<strategy>_<model>_seed<n>[_t<temperature>][_<run-name>]/`:

- `config.json`: settings of the run
- `summary.json`: pass@1, LLM calls, tokens, time
- `results.jsonl`: one line per problem. For Reflexion it contains the full trace: internal tests, and per trial the code, the test results, the feedback and the reflection. The traces of the runs used in the report are in the repository; those of short test runs are ignored by git.

`results/logs/` has the console logs of the full runs.

## Code layout

| Path | What |
|---|---|
| `ts/reflexion/` | **The method**: test generation (`testGen.ts`), Actor, Evaluator, Self-Reflection, memory, and the loop (Algorithm 1, `loop.ts`) |
| `ts/strategies/` | Registry of strategies; `baseline.ts` is the single-call baseline |
| `ts/llm/` | OpenAI-compatible client (Ollama), code extraction from replies |
| `ts/exec/` | Python executor: temp dir, timeouts, no secrets, refuses to run as root; hidden-test check and per-assert runner |
| `ts/data/` | HumanEval download and loader |
| `ts/eval/` | pass@1, pass@k, mean ± std, McNemar test and bootstrap CI |
| `ts/experiment/` | Runner, results saving, resume |
| `ts/cli/` | Command-line entry points (`npm run ...`) |
| `docs/` | Report web page |

The pipeline is TypeScript (Node 22, run with `tsx`); the generated code is executed with Python 3.11 in the same container. The Reflexion loop never sees the hidden tests (`problem.test`, `canonical_solution`); they are used only by the runner for the final score.

## Troubleshooting

- `Cannot connect to the Docker daemon`: start Docker Desktop.
- `check-llm` fails: make sure Ollama is running on the host (`curl http://localhost:11434/api/tags` should list `qwen2.5-coder:7b`).
- `no space left on device`: free disk space; finished problems are kept, so the run resumes afterwards.

## AI use

The infrastructure (`ts/` outside `ts/reflexion/`) and the Reflexion implementation in `ts/reflexion/` were written with Claude (Anthropic) and reviewed and edited by Mahya. Details are in the separate AI-use declaration.
