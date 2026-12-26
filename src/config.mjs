// G-CAT Coding Tool Helper — configuration, endpoints, and safe file writes.
//
// Routing (see docs/ROUTING.md):
//   Today the public G-CAT API lives on https://ai.gcat.ir (panel + API,
//   OpenAI-compatible /v1/*, one key for Claude/GPT/Gemini/DeepSeek/...).
//   The target architecture (infra repo, ARCHITECTURE v3.1) moves the panel
//   to panel.gcat.ir and makes https://api.gcat.ir the sole public LLM API
//   endpoint. The helper therefore ships both as named "plans" and lets the
//   user switch with one command when the cutover happens — no code change,
//   no reinstall:  gcat-helper auth --plan api
import { existsSync, mkdirSync, readFileSync, writeFileSync, copyFileSync, chmodSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

export const PLANS = {
  // Current production endpoint (landing page: curl https://ai.gcat.ir/v1/chat/completions)
  current: {
    id: "current",
    label: "G-CAT (current) — ai.gcat.ir",
    openaiBase: "https://ai.gcat.ir/v1",
    anthropicBase: "https://ai.gcat.ir",
    panelUrl: "https://ai.gcat.ir",
  },
  // Target architecture endpoint (api.gcat.ir = pure /v1/*, panel.gcat.ir = UI).
  // Selectable today so the cutover is a config flip, not a release.
  api: {
    id: "api",
    label: "G-CAT (target) — api.gcat.ir",
    openaiBase: "https://api.gcat.ir/v1",
    anthropicBase: "https://api.gcat.ir",
    panelUrl: "https://panel.gcat.ir",
  },
};

export const DEFAULT_PLAN = "current";
// G-CAT's own routed combos, seen in the live catalogue (2026-12-26);
// the wizard always prefers the live catalogue from GET /v1/models.
export const FALLBACK_MODELS = ["gcat-1-chiron", "gcat-1-hera", "gcat-1-clio"];

/** Order a catalogue so G-CAT combos come first, free/third-party last. */
export function rankModels(models) {
  const score = (id) => id.startsWith("gcat-") ? 0 : id.includes(":free") ? 2 : 1;
  return [...models].sort((a, b) => score(a) - score(b));
}

export function helperHome(env = process.env) {
  return env.GCAT_HELPER_HOME || join(homedir(), ".gcat-helper");
}
export function configPath(env = process.env) {
  return join(helperHome(env), "config.json");
}

export function loadConfig(env = process.env) {
  const path = configPath(env);
  let stored = {};
  if (existsSync(path)) {
    try { stored = JSON.parse(readFileSync(path, "utf8")); } catch { stored = {}; }
  }
  const plan = PLANS[stored.plan] ? stored.plan : DEFAULT_PLAN;
  return {
    lang: stored.lang === "fa" ? "fa" : "en",
    plan,
    // Env wins over the stored key so CI / shared machines never persist secrets.
    apiKey: env.GCAT_API_KEY || env.GCAT_KEY || stored.apiKey || "",
    model: stored.model || "",
    smallModel: stored.smallModel || "",
    tools: Array.isArray(stored.tools) ? stored.tools : [],
    mcpServers: stored.mcpServers && typeof stored.mcpServers === "object" ? stored.mcpServers : {},
    baseUrlOverride: stored.baseUrlOverride || "",
  };
}

export function endpoints(cfg) {
  const plan = PLANS[cfg.plan] || PLANS[DEFAULT_PLAN];
  if (cfg.baseUrlOverride) {
    const root = cfg.baseUrlOverride.replace(/\/+$/, "").replace(/\/v1$/, "");
    return { openaiBase: `${root}/v1`, anthropicBase: root, panelUrl: plan.panelUrl };
  }
  return { openaiBase: plan.openaiBase, anthropicBase: plan.anthropicBase, panelUrl: plan.panelUrl };
}

export function saveConfig(cfg, env = process.env) {
  const path = configPath(env);
  mkdirSync(dirname(path), { recursive: true });
  const { apiKey, ...rest } = cfg;
  // Persist the key only when it did not come from the environment.
  const fromEnv = Boolean(env.GCAT_API_KEY || env.GCAT_KEY);
  const data = { ...rest, ...(apiKey && !fromEnv ? { apiKey } : {}) };
  writeFileSync(path, JSON.stringify(data, null, 2) + "\n", { mode: 0o600 });
  try { chmodSync(path, 0o600); } catch { /* Windows */ }
  return path;
}

export function maskKey(key) {
  if (!key) return "(none)";
  if (key.length <= 8) return "••••";
  return `${key.slice(0, 4)}••••${key.slice(-4)}`;
}

/** Read a JSON file, returning {} when missing; throws on invalid JSON. */
export function readJson(path) {
  if (!existsSync(path)) return {};
  const raw = readFileSync(path, "utf8").trim();
  if (!raw) return {};
  return JSON.parse(raw);
}

/**
 * Merge-write a JSON config file: backs up the previous version next to it
 * (<file>.gcat-backup-<timestamp>) and never deletes unrelated keys.
 * Returns { path, backup } — with dryRun, writes nothing.
 */
export function writeJsonMerged(path, mutate, { dryRun = false } = {}) {
  const current = readJson(path);
  const next = mutate(structuredClone(current)) ?? current;
  if (dryRun) return { path, backup: null, next, dryRun: true };
  mkdirSync(dirname(path), { recursive: true });
  let backup = null;
  if (existsSync(path)) {
    backup = `${path}.gcat-backup-${new Date().toISOString().replace(/[:.]/g, "-")}`;
    copyFileSync(path, backup);
  }
  writeFileSync(path, JSON.stringify(next, null, 2) + "\n");
  return { path, backup, next };
}

export function writeTextMerged(path, content, { dryRun = false } = {}) {
  if (dryRun) return { path, backup: null, dryRun: true };
  mkdirSync(dirname(path), { recursive: true });
  let backup = null;
  if (existsSync(path)) {
    backup = `${path}.gcat-backup-${new Date().toISOString().replace(/[:.]/g, "-")}`;
    copyFileSync(path, backup);
  }
  writeFileSync(path, content);
  return { path, backup };
}

/** Fetch the live model catalogue; returns [] on any failure. */
export async function fetchModels(cfg, fetchImpl = fetch) {
  const { openaiBase } = endpoints(cfg);
  try {
    const res = await fetchImpl(`${openaiBase}/models`, {
      headers: cfg.apiKey ? { Authorization: `Bearer ${cfg.apiKey}` } : {},
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return { ok: false, status: res.status, models: [] };
    const body = await res.json();
    const models = (body.data || []).map((m) => m.id).filter(Boolean);
    return { ok: true, status: res.status, models };
  } catch (err) {
    return { ok: false, status: 0, models: [], error: String(err?.cause?.code || err?.message || err) };
  }
}
