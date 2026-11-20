/**
 * Memory.
 *
 * Paper: short-term memory is the current trajectory; long-term memory keeps
 * the reflections from earlier trials, usually bounded to the last few.
 */
import { NotImplementedError } from "./todo.ts";

/** TODO(Mahya): implement. Change the methods to whatever your loop needs. */
export class ReflexionMemory {
  constructor(readonly capacity: number) {}

  add(reflection: string): void {
    void reflection;
    throw new NotImplementedError("ReflexionMemory.add");
  }

  getReflections(): string[] {
    throw new NotImplementedError("ReflexionMemory.getReflections");
  }
}
