/** Smoke test: can we reach the configured LLM? (TypeScript twin of scripts/check_llm.py) */
import { loadLlmConfig } from "../config/env.ts";
import { LlmClient } from "../llm/client.ts";

const config = loadLlmConfig();
const llm = new LlmClient(config, { maxRetries: 0, timeoutMs: 60_000 });
const reply = await llm.chat([{ role: "user", content: "Reply with the single word: ok" }]);
console.log(`LLM (${config.model} @ ${config.baseUrl}) says: ${reply.content.trim()} [${reply.latencyMs} ms]`);
