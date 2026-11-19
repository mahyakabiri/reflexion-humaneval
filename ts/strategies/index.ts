import type { Strategy } from "../experiment/types.ts";
import { reflexionStrategy } from "../reflexion/loop.ts";
import { baselineStrategy } from "./baseline.ts";

export const STRATEGIES: Record<string, Strategy> = {
  baseline: baselineStrategy,
  reflexion: reflexionStrategy,
};
