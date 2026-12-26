import { test } from "node:test";
import assert from "node:assert/strict";
import { TOOLS, TOOL_IDS } from "../src/tools.mjs";

const cfg = { plan: "current", apiKey: "sk-test", model: "gpt-4o", smallModel: "", baseUrlOverride: "" };

test("all adapters dry-run without touching the real home directory", () => {
  assert.deepEqual(TOOL_IDS, ["claude", "codex", "opencode"]);
  for (const id of TOOL_IDS) {
    const r = TOOLS[id].configure(cfg, { dryRun: true });
    assert.equal(r.dryRun, true, id);
    assert.ok(r.path.length > 0, id);
  }
});

test("claude adapter writes G-CAT env and preserves other settings", () => {
  const r = TOOLS.claude.configure(cfg, { dryRun: true });
  assert.equal(r.next.env.ANTHROPIC_BASE_URL, "https://ai.gcat.ir");
  assert.equal(r.next.env.ANTHROPIC_AUTH_TOKEN, "sk-test");
  assert.equal(r.next.env.ANTHROPIC_MODEL, "gpt-4o");
});

test("opencode adapter registers the gcat provider", () => {
  const r = TOOLS.opencode.configure(cfg, { dryRun: true });
  assert.equal(r.next.provider.gcat.options.baseURL, "https://ai.gcat.ir/v1");
  assert.equal(r.next.model, "gcat/gpt-4o");
});
