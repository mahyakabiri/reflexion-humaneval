import assert from "node:assert/strict";
import { test } from "node:test";

import { LlmClient, LlmHttpError } from "./client.ts";

const config = { baseUrl: "http://llm.test/v1", apiKey: "k", model: "m" };

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

test("sends an OpenAI-style request and counts tokens", async () => {
  let seen: { url: string; body: Record<string, unknown> } | undefined;
  const fetchImpl = (async (url: string, init: RequestInit) => {
    seen = { url, body: JSON.parse(init.body as string) };
    return jsonResponse(200, {
      choices: [{ message: { content: "ok" } }],
      usage: { prompt_tokens: 5, completion_tokens: 1 },
    });
  }) as unknown as typeof fetch;

  const llm = new LlmClient(config, { fetchImpl });
  const res = await llm.chat([{ role: "user", content: "hi" }], { seed: 7, maxTokens: 10 });

  assert.equal(res.content, "ok");
  assert.equal(seen?.url, "http://llm.test/v1/chat/completions");
  assert.equal(seen?.body.model, "m");
  assert.equal(seen?.body.seed, 7);
  assert.equal(seen?.body.max_tokens, 10);
  assert.equal(seen?.body.temperature, 0);
  assert.deepEqual(llm.usage, { calls: 1, promptTokens: 5, completionTokens: 1 });
});

test("does not retry a 400", async () => {
  let calls = 0;
  const fetchImpl = (async () => {
    calls++;
    return jsonResponse(400, { error: "bad" });
  }) as unknown as typeof fetch;
  const llm = new LlmClient(config, { fetchImpl, maxRetries: 3 });
  await assert.rejects(llm.chat([{ role: "user", content: "x" }]), LlmHttpError);
  assert.equal(calls, 1);
});

test("retries a 500 and then succeeds", async () => {
  let calls = 0;
  const fetchImpl = (async () => {
    calls++;
    return calls === 1 ? jsonResponse(500, {}) : jsonResponse(200, { choices: [{ message: { content: "ok" } }] });
  }) as unknown as typeof fetch;
  const llm = new LlmClient(config, { fetchImpl, maxRetries: 1 });
  const res = await llm.chat([{ role: "user", content: "x" }]);
  assert.equal(res.content, "ok");
  assert.equal(calls, 2);
});
