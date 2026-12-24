import type { Strategy } from "../experiment/types.ts";
import { reflexionBestStrategy, reflexionStrategy, reflexionTmbwStrategy } from "../reflexion/loop.ts";
import { baselineStrategy } from "./baseline.ts";

export const STRATEGIES: Record<string, Strategy> = {
  baseline: baselineStrategy,
  reflexion: reflexionStrategy,
  "reflexion-best": reflexionBestStrategy,
  "reflexion-tmbw": reflexionTmbwStrategy,
};
