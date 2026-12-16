# Reflexion core

Everything in this folder is the **method** of the paper. Mahya asked Claude
to write it (the CMP5103 instructor allows AI-written code), and she reviews
it and fixes or requests fixes. This must be declared in the report's AI-use
section. The only fixed contract is `Strategy` in `ts/experiment/types.ts`,
which the runner calls.

| File | Paper component |
|---|---|
| `testGen.ts` | Internal (self-generated) unit tests |
| `evaluator.ts` | Evaluator: turns internal test results into feedback text |
| `actor.ts` | Actor: writes / rewrites the implementation |
| `selfReflect.ts` | Self-Reflection model: verbal feedback on a failed attempt |
| `memory.ts` | Long-term memory of reflections |
| `loop.ts` | The Reflexion loop (Algorithm 1), exported as `reflexionStrategy` |
| `*.test.ts` | Unit tests with a fake LLM (`npm test`) |

Infrastructure you can call from here (already written, in TypeScript):

- `ctx.llm.chat(messages, { temperature, seed, maxTokens })` from `ts/llm/client.ts`
- `extractPythonCode(reply)` from `ts/llm/extractCode.ts`
- `runAssertions(problem, code, tests)` from `ts/exec/pythonExecutor.ts`: runs
  each assert separately and returns pass/fail, error and (for `==` asserts)
  the actual value.

Do **not** use `problem.test`, `problem.canonical_solution` or
`evaluateHumanEval` inside the loop: those are the hidden tests, used only by
the runner for the final score.

Run it with:

```bash
npm run experiment -- --strategy reflexion --limit 5 --max-iters 5
```
