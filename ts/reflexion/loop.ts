/**
 * The Reflexion loop (Algorithm 1 in Shinn et al., 2023), as a Strategy the
 * experiment runner can call.
 *
 * Available: ctx.llm, ctx.seed, ctx.maxIterations, ctx.log, plus
 * runAssertions() from ../exec/pythonExecutor.ts and the components in this
 * folder. Never use problem.test / canonical_solution here.
 */
import type { Strategy } from "../experiment/types.ts";
import { NotImplementedError } from "./todo.ts";

export const reflexionStrategy: Strategy = {
  name: "reflexion",
  /**
   * TODO(Mahya): implement.
   * Return the final code, how many iterations were used, and a `trace`
   * (e.g. code, feedback and reflection per iteration) for your analysis.
   */
  async solve(problem, ctx) {
    void problem;
    void ctx;
    throw new NotImplementedError("reflexionStrategy.solve (the Reflexion loop)");
  },
};
