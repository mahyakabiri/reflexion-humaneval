/**
 * Runs untrusted, LLM-generated Python code.
 *
 * Safety measures (this is NOT a full sandbox, the Docker container is the
 * outer boundary):
 * - refuses to run as root (the container runs as the `runner` user)
 * - fresh temporary directory per run, used as cwd, deleted afterwards
 * - minimal environment: no API keys or other secrets are passed through
 * - wall-clock timeout; on timeout the whole process group is killed
 * - stdout/stderr are capped so an infinite print loop cannot fill memory
 */
import { spawn } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import type { HumanEvalProblem } from "../data/humaneval.ts";
import { buildHumanEvalTestProgram, buildProgram } from "./program.ts";

export type ExecStatus = "passed" | "failed" | "timeout";

export interface ExecResult {
  status: ExecStatus;
  exitCode: number | null;
  stdout: string;
  stderr: string;
  /** Last line of the Python traceback, e.g. "AssertionError" or "NameError: name 'x' is not defined". */
  error?: string;
  durationMs: number;
}

export interface ExecOptions {
  timeoutMs?: number;
  /** Python binary. Default: PYTHON_BIN env var, else "python3". */
  pythonBin?: string;
  /** Max characters kept from stdout and from stderr. */
  maxOutputChars?: number;
}

const DEFAULT_TIMEOUT_MS = 10_000;
const DEFAULT_MAX_OUTPUT = 20_000;

function assertNotRoot(): void {
  const isRoot = typeof process.getuid === "function" && process.getuid() === 0;
  if (isRoot && process.env.ALLOW_ROOT_EXECUTION !== "1") {
    throw new Error(
      "Refusing to run generated code as root. Run inside the Docker container (user `runner`), " +
        "or set ALLOW_ROOT_EXECUTION=1 if you really know what you are doing.",
    );
  }
}

/** Runs `python3 -I <file> [args]` inside a temp dir and returns what happened. */
export async function runPythonFiles(
  files: Record<string, string>,
  entryFile: string,
  args: string[] = [],
  options: ExecOptions = {},
): Promise<ExecResult> {
  assertNotRoot();
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxOutput = options.maxOutputChars ?? DEFAULT_MAX_OUTPUT;
  const pythonBin = options.pythonBin ?? process.env.PYTHON_BIN ?? "python3";

  const dir = await mkdtemp(join(tmpdir(), "reflexion-exec-"));
  try {
    for (const [name, content] of Object.entries(files)) {
      await writeFile(join(dir, name), content);
    }

    const started = Date.now();
    return await new Promise<ExecResult>((resolve, reject) => {
      const child = spawn(pythonBin, ["-I", entryFile, ...args], {
        cwd: dir,
        // Only what Python needs. Secrets in process.env are not inherited.
        env: {
          PATH: process.env.PATH ?? "/usr/local/bin:/usr/bin:/bin",
          HOME: dir,
          LANG: "C.UTF-8",
          PYTHONDONTWRITEBYTECODE: "1",
          PYTHONHASHSEED: "0",
        },
        stdio: ["ignore", "pipe", "pipe"],
        // Own process group, so we can kill children the code may spawn.
        detached: true,
      });

      let stdout = "";
      let stderr = "";
      let timedOut = false;
      child.stdout.setEncoding("utf8");
      child.stderr.setEncoding("utf8");
      child.stdout.on("data", (chunk: string) => {
        if (stdout.length < maxOutput) stdout += chunk.slice(0, maxOutput - stdout.length);
      });
      child.stderr.on("data", (chunk: string) => {
        if (stderr.length < maxOutput) stderr += chunk.slice(0, maxOutput - stderr.length);
      });

      const timer = setTimeout(() => {
        timedOut = true;
        killGroup(child.pid);
      }, timeoutMs);

      child.on("error", (err) => {
        clearTimeout(timer);
        reject(new Error(`Could not start ${pythonBin}: ${err.message}`));
      });

      child.on("close", (exitCode) => {
        clearTimeout(timer);
        killGroup(child.pid); // clean up any leftover grandchildren
        const durationMs = Date.now() - started;
        if (timedOut) {
          resolve({ status: "timeout", exitCode, stdout, stderr, error: `Timeout after ${timeoutMs} ms`, durationMs });
          return;
        }
        const status: ExecStatus = exitCode === 0 ? "passed" : "failed";
        const error = status === "failed" ? lastTracebackLine(stderr) : undefined;
        resolve({ status, exitCode, stdout, stderr, ...(error !== undefined && { error }), durationMs });
      });
    });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/** Runs a single Python source string. */
export function runPython(source: string, options: ExecOptions = {}): Promise<ExecResult> {
  return runPythonFiles({ "main.py": source }, "main.py", [], options);
}

/**
 * Official HumanEval check: prompt + code + hidden `check(entry_point)`.
 * Use this ONLY for the final pass@1 score, never as feedback to the agent
 * (that would leak the hidden tests; Reflexion uses self-generated tests).
 */
export function evaluateHumanEval(
  problem: HumanEvalProblem,
  code: string,
  options: ExecOptions = {},
): Promise<ExecResult> {
  return runPython(buildHumanEvalTestProgram(problem, code), options);
}

// ---------------------------------------------------------------------------
// Running a list of assert statements one by one (for internal/self-generated tests)
// ---------------------------------------------------------------------------

export interface AssertionResult {
  test: string;
  passed: boolean;
  /** e.g. "AssertionError", "Timeout", "ZeroDivisionError: division by zero" */
  error?: string;
  /**
   * For tests shaped like `assert f(x) == expected`: repr() of what f(x)
   * actually returned. Useful when writing feedback for the model.
   */
  actual?: string;
}

export interface AssertionsRunResult {
  /** True when every assertion passed (false if there were none). */
  allPassed: boolean;
  results: AssertionResult[];
  /** Set when the program itself does not run (syntax error, crash at import, ...). */
  programError?: string;
  timedOut: boolean;
  durationMs: number;
}

const RESULT_MARKER = "__REFLEXION_RESULT__";

/**
 * Python side of runAssertions. Executes the program once, then each test in
 * the same namespace with its own time limit, and prints a JSON result line.
 */
const ASSERTIONS_HARNESS = String.raw`
import ast, contextlib, io, json, signal, sys

MARKER = "${RESULT_MARKER}"
payload = json.load(open(sys.argv[1], encoding="utf-8"))

class _Timeout(BaseException):
    pass

def _on_alarm(signum, frame):
    raise _Timeout()

signal.signal(signal.SIGALRM, _on_alarm)

def _fmt(e):
    msg = str(e)
    return type(e).__name__ + (": " + msg if msg else "")

def _emit(obj):
    sys.__stdout__.write("\n" + MARKER + json.dumps(obj) + "\n")
    sys.__stdout__.flush()

ns = {"__name__": "solution"}
sink = io.StringIO()
try:
    signal.setitimer(signal.ITIMER_REAL, payload["per_test_timeout_s"])
    with contextlib.redirect_stdout(sink):
        exec(compile(payload["program"], "solution.py", "exec"), ns)
except BaseException as e:
    _emit({"program_error": "Timeout" if isinstance(e, _Timeout) else _fmt(e), "results": []})
    sys.exit(0)
finally:
    signal.setitimer(signal.ITIMER_REAL, 0)

def _actual(test):
    """For 'assert <expr> == <expected>', return repr(<expr>)."""
    try:
        node = ast.parse(test).body[0]
        if isinstance(node, ast.Assert) and isinstance(node.test, ast.Compare) \
                and len(node.test.ops) == 1 and isinstance(node.test.ops[0], ast.Eq):
            signal.setitimer(signal.ITIMER_REAL, payload["per_test_timeout_s"])
            with contextlib.redirect_stdout(sink):
                value = eval(compile(ast.Expression(node.test.left), "<test>", "eval"), ns)
            return repr(value)[:300]
    except BaseException:
        pass
    finally:
        signal.setitimer(signal.ITIMER_REAL, 0)
    return None

results = []
for test in payload["tests"]:
    entry = {"test": test, "passed": False}
    try:
        signal.setitimer(signal.ITIMER_REAL, payload["per_test_timeout_s"])
        with contextlib.redirect_stdout(sink):
            exec(compile(test, "<test>", "exec"), ns)
        signal.setitimer(signal.ITIMER_REAL, 0)
        entry["passed"] = True
    except _Timeout:
        entry["error"] = "Timeout"
    except BaseException as e:
        signal.setitimer(signal.ITIMER_REAL, 0)
        entry["error"] = _fmt(e)
        actual = _actual(test)
        if actual is not None:
            entry["actual"] = actual
    finally:
        signal.setitimer(signal.ITIMER_REAL, 0)
    results.append(entry)

_emit({"results": results})
`;

export interface AssertionsOptions extends ExecOptions {
  /** Time limit for each single assert, in ms. Default 3000. */
  perTestTimeoutMs?: number;
}

/**
 * Runs `tests` (Python assert statements, e.g. "assert add(1, 2) == 3")
 * against `prompt + code`, each separately, and reports which ones pass.
 */
export async function runAssertions(
  problem: Pick<HumanEvalProblem, "prompt" | "entry_point">,
  code: string,
  tests: string[],
  options: AssertionsOptions = {},
): Promise<AssertionsRunResult> {
  const perTestTimeoutMs = options.perTestTimeoutMs ?? 3_000;
  const payload = {
    program: buildProgram(problem, code),
    tests,
    per_test_timeout_s: perTestTimeoutMs / 1000,
  };
  // Overall limit: every test may use its full budget, plus startup time.
  const timeoutMs = options.timeoutMs ?? perTestTimeoutMs * (tests.length + 2) + 2_000;

  const run = await runPythonFiles(
    { "harness.py": ASSERTIONS_HARNESS, "payload.json": JSON.stringify(payload) },
    "harness.py",
    ["payload.json"],
    { ...options, timeoutMs },
  );

  const line = run.stdout
    .split("\n")
    .reverse()
    .find((l) => l.startsWith(RESULT_MARKER));

  if (run.status === "timeout" || line === undefined) {
    return {
      allPassed: false,
      results: tests.map((test) => ({ test, passed: false, error: run.status === "timeout" ? "Timeout" : "NotRun" })),
      programError: run.status === "timeout" ? "Timeout" : (run.error ?? "Harness produced no result"),
      timedOut: run.status === "timeout",
      durationMs: run.durationMs,
    };
  }

  const parsed = JSON.parse(line.slice(RESULT_MARKER.length)) as {
    results: AssertionResult[];
    program_error?: string;
  };
  if (parsed.program_error !== undefined) {
    return {
      allPassed: false,
      results: tests.map((test) => ({ test, passed: false, error: parsed.program_error })),
      programError: parsed.program_error,
      timedOut: false,
      durationMs: run.durationMs,
    };
  }
  return {
    allPassed: parsed.results.length > 0 && parsed.results.every((r) => r.passed),
    results: parsed.results,
    timedOut: false,
    durationMs: run.durationMs,
  };
}

// ---------------------------------------------------------------------------

function killGroup(pid: number | undefined): void {
  if (pid === undefined) return;
  try {
    process.kill(-pid, "SIGKILL");
  } catch {
    // Already gone.
  }
}

function lastTracebackLine(stderr: string): string | undefined {
  const lines = stderr.trim().split("\n").filter((l) => l.trim() !== "");
  return lines.at(-1)?.trim();
}
