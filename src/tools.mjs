// Coding-tool adapters: detect, install, and load the G-CAT plan into each tool.
// Every adapter merges into the tool's own config (with a timestamped backup)
// and touches only G-CAT-owned keys, so existing setups survive.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { endpoints, readJson, writeJsonMerged, writeTextMerged } from "./config.mjs";

export function which(cmd) {
  const probe = process.platform === "win32" ? "where" : "which";
  const r = spawnSync(probe, [cmd], { encoding: "utf8" });
  return r.status === 0 ? r.stdout.trim().split(/\r?\n/)[0] : null;
}

function versionOf(cmd, args = ["--version"]) {
  const r = spawnSync(cmd, args, { encoding: "utf8", timeout: 8000 });
  const out = `${r.stdout || ""}${r.stderr || ""}`.trim().split(/\r?\n/)[0];
  return r.status === 0 && out ? out : null;
}

const home = () => homedir();

export const TOOLS = {
  claude: {
    id: "claude",
    label: "Claude Code",
    command: "claude",
    install: ["npm", ["install", "-g", "@anthropic-ai/claude-code"]],
    configPath: () => join(home(), ".claude", "settings.json"),
    detect() { const p = which("claude"); return { installed: Boolean(p), path: p, version: p ? versionOf("claude") : null }; },
    configure(cfg, opts = {}) {
      const { anthropicBase } = endpoints(cfg);
      return writeJsonMerged(this.configPath(), (s) => {
        s.env = { ...(s.env || {}),
          ANTHROPIC_BASE_URL: anthropicBase,
          ANTHROPIC_AUTH_TOKEN: cfg.apiKey,
          ...(cfg.model ? { ANTHROPIC_MODEL: cfg.model } : {}),
          ...(cfg.smallModel ? { ANTHROPIC_SMALL_FAST_MODEL: cfg.smallModel } : {}),
        };
        return s;
      }, opts);
    },
    unconfigure(opts = {}) {
      return writeJsonMerged(this.configPath(), (s) => {
        if (s.env) for (const k of ["ANTHROPIC_BASE_URL", "ANTHROPIC_AUTH_TOKEN", "ANTHROPIC_MODEL", "ANTHROPIC_SMALL_FAST_MODEL"]) delete s.env[k];
        return s;
      }, opts);
    },
    isConfigured() {
      try { return Boolean(readJson(this.configPath()).env?.ANTHROPIC_BASE_URL?.includes("gcat.ir")); }
      catch { return false; }
    },
  },

  codex: {
    id: "codex",
    label: "Codex",
    command: "codex",
    install: ["npm", ["install", "-g", "@openai/codex"]],
    configPath: () => join(home(), ".codex", "config.toml"),
    detect() { const p = which("codex"); return { installed: Boolean(p), path: p, version: p ? versionOf("codex") : null }; },
    configure(cfg, opts = {}) {
      const { openaiBase } = endpoints(cfg);
      const path = this.configPath();
      const existing = existsSync(path) ? readFileSync(path, "utf8") : "";
      // Strip any previous G-CAT block, keep everything else byte-for-byte.
      const kept = existing.replace(/# >>> gcat-helper[\s\S]*?# <<< gcat-helper\n?/g, "").trimEnd();
      const block = [
        "# >>> gcat-helper (managed — edit via `gcat-helper configure codex`)",
        ...(cfg.model ? [`model = "${cfg.model}"`] : []),
        `model_provider = "gcat"`,
        "",
        "[model_providers.gcat]",
        `name = "G-CAT"`,
        `base_url = "${openaiBase}"`,
        `env_key = "GCAT_API_KEY"`,
        // OmniRoute speaks the OpenAI surface; if your deployment exposes
        // /v1/responses, switch this to "responses".
        `wire_api = "${opts.wireApi || "chat"}"`,
        "# <<< gcat-helper",
        "",
      ].join("\n");
      const result = writeTextMerged(path, (kept ? kept + "\n\n" : "") + block, opts);
      result.note = "Codex reads the key from the GCAT_API_KEY environment variable — export it in your shell profile.";
      return result;
    },
    unconfigure(opts = {}) {
      const path = this.configPath();
      if (!existsSync(path)) return { path, backup: null };
      const kept = readFileSync(path, "utf8").replace(/# >>> gcat-helper[\s\S]*?# <<< gcat-helper\n?/g, "");
      return writeTextMerged(path, kept, opts);
    },
    isConfigured() {
      try { return existsSync(this.configPath()) && readFileSync(this.configPath(), "utf8").includes("gcat.ir"); }
      catch { return false; }
    },
  },

  opencode: {
    id: "opencode",
    label: "OpenCode",
    command: "opencode",
    install: ["npm", ["install", "-g", "opencode-ai"]],
    configPath: () => join(home(), ".config", "opencode", "opencode.json"),
    detect() { const p = which("opencode"); return { installed: Boolean(p), path: p, version: p ? versionOf("opencode") : null }; },
    configure(cfg, opts = {}) {
      const { openaiBase } = endpoints(cfg);
      const models = {};
      for (const m of [cfg.model, cfg.smallModel].filter(Boolean)) models[m] = { name: m };
      return writeJsonMerged(this.configPath(), (s) => {
        s.$schema = s.$schema || "https://opencode.ai/config.json";
        s.provider = { ...(s.provider || {}), gcat: {
          npm: "@ai-sdk/openai-compatible",
          name: "G-CAT",
          options: { baseURL: openaiBase, apiKey: cfg.apiKey },
          models,
        } };
        if (cfg.model) s.model = `gcat/${cfg.model}`;
        if (cfg.smallModel) s.small_model = `gcat/${cfg.smallModel}`;
        return s;
      }, opts);
    },
    unconfigure(opts = {}) {
      return writeJsonMerged(this.configPath(), (s) => {
        if (s.provider) delete s.provider.gcat;
        if (typeof s.model === "string" && s.model.startsWith("gcat/")) delete s.model;
        if (typeof s.small_model === "string" && s.small_model.startsWith("gcat/")) delete s.small_model;
        return s;
      }, opts);
    },
    isConfigured() {
      try { return Boolean(readJson(this.configPath()).provider?.gcat); } catch { return false; }
    },
  },
};

export const TOOL_IDS = Object.keys(TOOLS);

export function installTool(id, { dryRun = false } = {}) {
  const tool = TOOLS[id];
  if (!tool) throw new Error(`Unknown tool: ${id} (known: ${TOOL_IDS.join(", ")})`);
  const [cmd, args] = tool.install;
  if (dryRun) return { dryRun: true, command: `${cmd} ${args.join(" ")}` };
  const r = spawnSync(cmd, args, { stdio: "inherit", shell: process.platform === "win32" });
  return { ok: r.status === 0, command: `${cmd} ${args.join(" ")}` };
}
