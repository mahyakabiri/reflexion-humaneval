/**
 * Memory.
 *
 * Paper: short-term memory is the current trajectory; long-term memory keeps
 * the reflections from earlier trials, bounded to the last few (the paper
 * uses a small bound, 1-3).
 *
 * Here: long-term memory is a bounded FIFO of reflection strings. Short-term
 * memory (the last code and its feedback) is passed to the Actor directly by
 * the loop, so it does not live in this class.
 */
export const DEFAULT_MEMORY_CAPACITY = 3;

export class ReflexionMemory {
  private readonly items: string[] = [];

  /** capacity = how many reflections are kept; the oldest is dropped first. */
  constructor(readonly capacity: number = DEFAULT_MEMORY_CAPACITY) {
    if (!Number.isInteger(capacity) || capacity < 1) {
      throw new Error(`ReflexionMemory capacity must be a positive integer, got ${capacity}`);
    }
  }

  /** Stores a reflection. Empty text is ignored. */
  add(reflection: string): void {
    const text = reflection.trim();
    if (text === "") return;
    this.items.push(text);
    while (this.items.length > this.capacity) this.items.shift();
  }

  /** Reflections from oldest to newest (a copy, so callers cannot change memory). */
  getReflections(): string[] {
    return [...this.items];
  }

  get size(): number {
    return this.items.length;
  }
}
