/**
 * Reads settings from environment variables.
 *
 * Inside Docker, docker-compose passes `.env` via `env_file`, so the values are
 * already in process.env. When running on the Mac directly, we load `.env`
 * ourselves with Node's built-in loader (no dotenv dependency needed).
 */
import { existsSync } from "node:fs";

if (existsSync(".env")) {
  // Does not override variables that are already set (e.g. by docker-compose).
  process.loadEnvFile(".env");
}

export interface LlmConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
}

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing environment variable ${name}. Copy .env.example to .env and fill it in.`);
  }
  return value;
}

export function loadLlmConfig(): LlmConfig {
  return {
    baseUrl: required("LLM_BASE_URL").replace(/\/+$/, ""),
    apiKey: process.env.LLM_API_KEY ?? "ollama",
    model: required("LLM_MODEL"),
  };
}

export function defaultSeed(): number {
  const raw = process.env.SEED;
  return raw === undefined || raw === "" ? 0 : Number.parseInt(raw, 10);
}
