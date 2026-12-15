# Reflexion on HumanEval: a reproduction

CMP5103 (Artificial Intelligence) semester project, Bahçeşehir University.
Reproduction of *Reflexion: Language Agents with Verbal Reinforcement Learning* (Shinn et al., 2023) on the HumanEval code generation benchmark.

## Setup

Requires Docker Desktop.

```bash
cp .env.example .env          # then pick an LLM option inside .env
docker compose build
```

### LLM options

| Option | How | Speed on M1 Pro |
|---|---|---|
| A. Ollama on the Mac | `brew install ollama && ollama pull qwen2.5-coder:7b` | Fast (Metal GPU) |
| B. Ollama in Docker | `docker compose --profile local-llm up -d` then `docker exec reflexion-ollama ollama pull qwen2.5-coder:7b` | Slow (CPU only, Docker on macOS has no GPU) |
| C. Hosted API | set `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL` in `.env` | Fast, costs money |

Check the connection:

```bash
docker compose run --rm app python scripts/check_llm.py
```

## TypeScript pipeline

The experiment pipeline is written in TypeScript (Node 22, run with `tsx`). The container has both Node and Python: Node drives the experiment, Python runs the generated code.

```bash
docker compose build
docker compose run --rm app npm run check-llm        # LLM reachable?
docker compose run --rm app npm run download-data    # HumanEval -> data/HumanEval.jsonl
docker compose run --rm app npm test                 # unit tests of the infrastructure
docker compose run --rm app npm run experiment -- --strategy baseline --limit 10
docker compose run --rm app npm run experiment -- --strategy baseline --seeds 0,1,2
docker compose run --rm app npm run summarize        # table of all runs, mean ± std over seeds
```

Interrupted runs resume where they stopped. Each run writes `results/<strategy>_<model>_seed<n>/` with `config.json`, `results.jsonl` (per problem, not committed) and `summary.json` (pass@1).

| Path | What | Written by |
|---|---|---|
| `ts/config/` | reads `.env` | Claude (infrastructure) |
| `ts/llm/` | OpenAI-compatible client (Ollama), code extraction from replies | Claude (infrastructure) |
| `ts/data/` | HumanEval download and loader | Claude (infrastructure) |
| `ts/exec/` | Python executor: temp dir, timeout, no secrets, refuses root; hidden-test check and per-assert runner | Claude (infrastructure) |
| `ts/eval/` | pass@1, unbiased pass@k, mean ± std | Claude (infrastructure) |
| `ts/experiment/` | runner, results saving, resume | Claude (infrastructure) |
| `ts/strategies/baseline.ts` | single-call baseline | Claude (infrastructure) |
| `ts/reflexion/` | **the method**: test generation, evaluator, actor, self-reflection, memory, loop | Claude, reviewed by Mahya (declare in AI-use section) |

## Layout

```
ts/              TypeScript pipeline (see above)
src/reflexion/   Python code
scripts/         entry points and utilities
results/         run outputs (jsonl ignored by git)
notebooks/       analysis and plots
```

## Plan

1. Environment setup
2. Baseline pass@1
3. Code executor
4. Self-generated tests
5. Reflexion loop
6. Experiments (3 seeds) and ablation
7. Report (GitHub Pages)
