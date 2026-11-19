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

## Layout

```
src/reflexion/   method code (dataset loading, executor, Reflexion loop)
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
