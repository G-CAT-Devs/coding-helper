import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PLANS, endpoints, loadConfig, maskKey, saveConfig, writeJsonMerged } from "../src/config.mjs";
import { normalizeServer, codexSnippet } from "../src/mcp.mjs";

test("plans map to the documented G-CAT endpoints", () => {
  assert.equal(PLANS.current.openaiBase, "https://ai.gcat.ir/v1");
  assert.equal(PLANS.api.openaiBase, "https://api.gcat.ir/v1");
  assert.equal(endpoints({ plan: "api" }).anthropicBase, "https://api.gcat.ir");
  assert.equal(endpoints({ plan: "current", baseUrlOverride: "https://x.example/v1/" }).openaiBase, "https://x.example/v1");
});

test("config round-trips and never persists an env-provided key", () => {
  const dir = mkdtempSync(join(tmpdir(), "gcat-helper-"));
  const env = { GCAT_HELPER_HOME: dir };
  saveConfig({ lang: "fa", plan: "api", apiKey: "sk-test-123456", model: "gpt-4o", smallModel: "", tools: ["claude"], mcpServers: {}, baseUrlOverride: "" }, env);
  const loaded = loadConfig(env);
  assert.equal(loaded.plan, "api"); assert.equal(loaded.apiKey, "sk-test-123456"); assert.equal(loaded.lang, "fa");

  const env2 = { GCAT_HELPER_HOME: dir, GCAT_API_KEY: "sk-from-env-9999" };
  saveConfig({ ...loaded, apiKey: "sk-from-env-9999" }, env2);
  assert.ok(!readFileSync(join(dir, "config.json"), "utf8").includes("sk-from-env"));
  assert.equal(loadConfig(env2).apiKey, "sk-from-env-9999");
});

test("writeJsonMerged merges, backs up, and dry-run writes nothing", () => {
  const dir = mkdtempSync(join(tmpdir(), "gcat-helper-"));
  const path = join(dir, "settings.json");
  writeFileSync(path, JSON.stringify({ keep: 1, env: { OTHER: "x" } }));
  const dry = writeJsonMerged(path, (s) => { s.env.NEW = "y"; return s; }, { dryRun: true });
  assert.equal(dry.next.env.NEW, "y");
  assert.ok(!readFileSync(path, "utf8").includes("NEW"));
  const real = writeJsonMerged(path, (s) => { s.env.NEW = "y"; return s; });
  const after = JSON.parse(readFileSync(path, "utf8"));
  assert.equal(after.keep, 1); assert.equal(after.env.OTHER, "x"); assert.equal(after.env.NEW, "y");
  assert.ok(real.backup && existsSync(real.backup));
});

test("maskKey and MCP normalisation", () => {
  assert.equal(maskKey(""), "(none)");
  assert.match(maskKey("sk-1234567890"), /^sk-1••••7890$/);
  assert.deepEqual(normalizeServer({ command: "npx", args: ["-y", "srv"] }), { type: "local", command: "npx", args: ["-y", "srv"] });
  assert.equal(normalizeServer({ url: "https://mcp.example" }).type, "remote");
  assert.throws(() => normalizeServer({}));
  assert.match(codexSnippet({ demo: { type: "local", command: "npx", args: ["srv"] } }), /\[mcp_servers\.demo\]/);
});

test("rankModels puts G-CAT combos first, free models last", async () => {
  const { rankModels } = await import("../src/config.mjs");
  assert.deepEqual(
    rankModels(["openrouter/x:free", "cx/gpt-6-luna", "gcat-1-hera", "gcat-1-chiron"]),
    ["gcat-1-hera", "gcat-1-chiron", "cx/gpt-6-luna", "openrouter/x:free"]);
});
