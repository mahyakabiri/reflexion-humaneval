/** Thrown by the stubs below until they are implemented. The runner stops on it. */
export class NotImplementedError extends Error {
  constructor(what: string) {
    super(`${what} is not implemented yet (see ts/reflexion/README.md)`);
    this.name = "NotImplementedError";
  }
}
