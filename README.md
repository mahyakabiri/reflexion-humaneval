# Reflexion on HumanEval: a reproduction

CMP5103 (Artificial Intelligence) semester project, Bahçeşehir University.
Reproduction of *Reflexion: Language Agents with Verbal Reinforcement Learning* (Shinn et al., 2023) on the HumanEval code generation benchmark, with local open code models: mainly `qwen2.5-coder:7b`, plus the 3B and 14B models of the same family.

**Report:** [`docs/report.pdf`](docs/report.pdf), web version [`docs/report/index.html`](docs/report/index.html), published with GitHub Pages at [mahyakabiri.github.io/reflexion-humaneval/report/](https://mahyakabiri.github.io/reflexion-humaneval/report/). The site root, [mahyakabiri.github.io/reflexion-humaneval](https://mahyakabiri.github.io/reflexion-humaneval/), shows the story page (below).

## Results in short

pass@1 on all 164 HumanEval problems:

| | Baseline | Reflexion (return last) | Reflexion (return best attempt) |
|---|---|---|---|
| 7B, temperature 0 (1 run) | 88.4% | 90.9% | 92.7% |
| 7B, temperature 0.2 (seeds 0, 1, 2) | 88.2 ± 0.4% | 88.2 ± 1.8% | 90.7 ± 0.9% (computed from the saved traces) |
| 3B, temperature 0 (1 run) | 84.8% | 83.5% | 86.6% (computed from the saved traces) |
| 14B, temperature 0 (1 run) | 92.1% | 92.1% | 93.9% (computed from the saved traces) |
| 7B, temperature 0, reflection told "a test may be wrong" | 88.4% | 89.0% | 90.9% (computed from the saved traces) |

Reflexion as described in the paper does not beat the baseline with any of the three model sizes (3B, 7B, 14B), because the self-written tests are often wrong (13%, 11% and 7% of them). Telling the reflection that a test may be wrong did not help. Returning the best attempt (our exploratory variant, chosen after seeing the first results) was ahead of the baseline in every run. See the report for the method, the analysis, the statistics and the limitations.

## Story page (optional)

`story/` is a small single-page app that presents the same findings as the report in a shorter, visual form (scrolling charts). Every number in it comes from `docs/data/analysis.json`. It is not needed to reproduce or grade the project, and you don't have to build or run it: the built page is already in `docs/` (`index.html` and `assets/`), so it is the start page of the GitHub Pages site, [mahyakabiri.github.io/reflexion-humaneval](https://mahyakabiri.github.io/reflexion-humaneval/). The full report is at [/report/](https://mahyakabiri.github.io/reflexion-humaneval/report/) and in `docs/report.pdf`. To run it locally anyway: `cd story && npm install && npm run dev`.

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

# Second model, temperature 0 (first: ollama pull qwen2.5-coder:3b; .env is not changed)
docker compose run --rm -e LLM_MODEL=qwen2.5-coder:3b app npm run experiment -- --strategy baseline  --seeds 0 --run-name full                # ~8 min
docker compose run --rm -e LLM_MODEL=qwen2.5-coder:3b app npm run experiment -- --strategy reflexion --seeds 0 --max-iters 3 --run-name full  # ~31 min

# Third model, temperature 0 (first: ollama pull qwen2.5-coder:14b; set Docker memory to 4 GB on a 16 GB Mac)
docker compose run --rm -e LLM_MODEL=qwen2.5-coder:14b app npm run experiment -- --strategy baseline  --seeds 0 --run-name full                # ~37 min
docker compose run --rm -e LLM_MODEL=qwen2.5-coder:14b app npm run experiment -- --strategy reflexion --seeds 0 --max-iters 3 --run-name full  # ~2 h

# Ablation: the reflection is told that a test may be wrong (7B)
docker compose run --rm app npm run experiment -- --strategy reflexion-tmbw --seeds 0 --max-iters 3 --run-name full  # ~55 min

# Tables and statistics
docker compose run --rm app npm run summarize         # every run; mean ± std over seeds per configuration
docker compose run --rm app npm run compare -- baseline_qwen2.5-coder-7b_seed0_full reflexion_qwen2.5-coder-7b_seed0_full
docker compose run --rm app npm run analysis          # all numbers + figures of the report (~5 min, no LLM calls)
```

`analysis` checks every internal test against the reference solution, computes the "return best" results from the traces, and the paired statistics. It writes `docs/data/analysis.json` and regenerates the figures in `docs/report/index.html`. It uses the hidden tests, so it is post-hoc analysis, never part of the Reflexion loop.

`compare` prints both pass@1 values, the problems where the two runs differ, the exact McNemar p-value and a 95% paired bootstrap confidence interval.

The "return best" numbers at temperature 0.2 in the report were computed from the traces of the `reflexion` runs (each trial's code is saved, and which attempt is returned does not change the trajectory). Running `--strategy reflexion-best --seeds 0,1,2 --max-iters 3 --temperature 0.2` produces them as separate runs.

Interrupted runs resume where they stopped: run the same command again.

### Experiment options

| Option | Meaning | Default |
|---|---|---|
| `--strategy` | `baseline`, `reflexion` (returns the last attempt, our reading of the paper's Algorithm 1), `reflexion-tmbw` (as `reflexion`, but the reflection prompt adds that a test may be wrong) or `reflexion-best` (returns the attempt with the best internal test score) | `baseline` |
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
| `ts/cli/` | Command-line entry points (`npm run ...`), including `analysis.ts` for the report's numbers and figures |
| `docs/` | GitHub Pages site: story page (`index.html`, `assets/`, built from `story/`), report web page (`report/index.html`), `report.pdf` and the data (`data/analysis.json`) |

The pipeline is TypeScript (Node 22, run with `tsx`); the generated code is executed with Python 3.11 in the same container. The Reflexion loop never sees the hidden tests (`problem.test`, `canonical_solution`); they are used only by the runner for the final score.

## Known issue

The docstring-example parser in `ts/reflexion/testGen.ts` does not strip inline comments after `>>>` examples. In HumanEval this only happens in HumanEval/32, whose two commented examples become invalid asserts. That problem failed in every run of every strategy. The code was left unchanged so it reproduces the reported runs exactly.

## Troubleshooting

- `Cannot connect to the Docker daemon`: start Docker Desktop.
- `check-llm` fails: make sure Ollama is running on the host (`curl http://localhost:11434/api/tags` should list `qwen2.5-coder:7b`).
- `no space left on device`: free disk space; finished problems are kept, so the run resumes afterwards.

## AI use

The use of AI tools in this project is described in the AI-use declaration submitted with the report.
