import assert from "node:assert/strict";
import { test } from "node:test";

import { extractPythonCode } from "./extractCode.ts";

test("takes the python block out of a chatty reply", () => {
  const reply = "Sure!\n```python\ndef f(x):\n    return x + 1\n```\nHope this helps.";
  assert.equal(extractPythonCode(reply), "def f(x):\n    return x + 1\n");
});

test("prefers a python block over other languages", () => {
  const reply = "```bash\npip install x\n```\n```py\nprint(1)\n```";
  assert.equal(extractPythonCode(reply), "print(1)\n");
});

test("returns the reply itself when there are no fences", () => {
  assert.equal(extractPythonCode("  return x\n"), "return x");
});
