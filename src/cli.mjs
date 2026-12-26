#!/usr/bin/env node
// G-CAT Coding Tool Helper — `npx @g-cat/coding-helper`
// Wizard by default; scriptable subcommands for everything it does.
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { PLANS, FALLBACK_MODELS, endpoints, fetchModels, loadConfig, maskKey, rankModels, saveConfig } from "./config.mjs";
import { TOOLS, TOOL_IDS, installTool } from "./tools.mjs";
import { normalizeServer, syncMcp } from "./mcp.mjs";
import { t } from "./i18n.mjs";

const HELP = `G-CAT Coding Tool Helper

Usage:
  npx @g-cat/coding-helper            Interactive wizard (language → plan → key → tools → MCP)
  gcat-helper auth <key> [--plan current|api] [--base-url URL]
  gcat-helper auth --plan api         Switch endpoint (ai.gcat.ir → api.gcat.ir cutover)
  gcat-helper status                  Show plan, key (masked), model, configured tools
  gcat-helper models                  List models available to your key (GET /v1/models)
  gcat-helper tools                   Detect Claude Code / Codex / OpenCode
  gcat-helper install <tool...>       npm-install missing tools
  gcat-helper configure <tool...> [--model M] [--small-model M] [--dry-run]
  gcat-helper unconfigure <tool...>   Remove G-CAT keys from tool configs (backups kept)
  gcat-helper mcp list
  gcat-helper mcp add <name> --command CMD [--args "a b"] | --url URL
  gcat-helper mcp remove <name>
  gcat-helper mcp sync [--dry-run]    Push the MCP registry into configured tools
  gcat-helper doctor [--probe]        Health check: Node, config, endpoint, tools (--probe also sends a 1-token completion)
  gcat-helper env                     Print shell exports for generic OpenAI/Anthropic tools

Options: --dry-run (show, don't write) · --yes (non-interactive) · --lang en|fa
Key can also come from GCAT_API_KEY. Get a key at https://ai.gcat.ir
`;

function parseArgs(argv) {
  const flags = {}; const positional = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const [k, v] = a.slice(2).split("=", 2);
      flags[k] = v !== undefined ? v : (argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[++i] : true);
    } else positional.push(a);
  }
  return { flags, positional };
}

const dryRunOf = (flags) => Boolean(flags["dry-run"]);

function requireKey(cfg) {
  if (!cfg.apiKey) { console.error(t(cfg.lang).noKey); process.exitCode = 1; return false; }
  return true;
}

async function pickModel(cfg, flags) {
  if (flags.model) cfg.model = String(flags.model);
  if (flags["small-model"]) cfg.smallModel = String(flags["small-model"]);
  if (!cfg.model) {
    const { models } = await fetchModels(cfg);
    cfg.model = rankModels(models)[0] || FALLBACK_MODELS[0];
  }
  return cfg;
}

async function configureTools(cfg, ids, flags) {
  await pickModel(cfg, flags);
  for (const id of ids) {
    const tool = TOOLS[id];
    if (!tool) { console.error(`Unknown tool: ${id} (known: ${TOOL_IDS.join(", ")})`); process.exitCode = 1; continue; }
    const det = tool.detect();
    if (!det.installed && !flags.yes && !dryRunOf(flags)) {
      console.log(`⚠ ${tool.label} not found in PATH — writing its config anyway; run \`gcat-helper install ${id}\`.`);
    }
    const r = tool.configure(cfg, { dryRun: dryRunOf(flags), wireApi: flags["wire-api"] });
    console.log(`${dryRunOf(flags) ? "[dry-run] would write" : "✓"} ${tool.label}: ${r.path}${r.backup ? `  (backup: ${r.backup})` : ""}`);
    if (r.note) console.log(`  ${r.note}`);
    if (!cfg.tools.includes(id)) cfg.tools.push(id);
  }
  if (!dryRunOf(flags)) saveConfig(cfg);
}

async function wizard(cfg, flags) {
  const rl = createInterface({ input: stdin, output: stdout });
  // Line queue: rl.question drops piped lines that arrive before the next
  // prompt is registered, so buffer them ourselves (TTY and pipe both work).
  const queue = []; const waiters = []; let closed = false;
  rl.on("line", (line) => { const w = waiters.shift(); if (w) w(line); else queue.push(line); });
  rl.on("close", () => { closed = true; while (waiters.length) waiters.shift()(""); });
  const ask = (prompt) => {
    stdout.write(prompt);
    if (queue.length) return Promise.resolve(queue.shift());
    if (closed) return Promise.resolve("");
    return new Promise((resolve) => waiters.push(resolve));
  };
  try {
    let s = t(cfg.lang);
    console.log(`\n🐱 ${s.welcome}\n${s.getKey} ${endpoints(cfg).panelUrl}\n`);
    if (!flags.yes) {
      const lang = (await ask(s.askLang)).trim();
      cfg.lang = lang === "2" ? "fa" : "en"; s = t(cfg.lang);
      const plan = (await ask(s.askPlan)).trim();
      cfg.plan = plan === "2" ? "api" : "current";
    }
    if (!cfg.apiKey) cfg.apiKey = (await ask(s.askKey)).trim();
    if (!requireKey(cfg)) return;
    const { ok, models, status } = await fetchModels(cfg);
    const catalogue = models.length ? rankModels(models) : FALLBACK_MODELS;
    console.log(ok ? `Models available to your key (${catalogue.length}): ${catalogue.slice(0, 12).join(", ")}${catalogue.length > 12 ? ", …" : ""}`
                   : `⚠ Could not list models (HTTP ${status || "network"}) — continuing with defaults; check the key with \`gcat-helper doctor\`.`);
    if (!flags.yes) {
      const m = (await ask(`${s.askModel}[${catalogue[0]}] `)).trim();
      cfg.model = m || catalogue[0];
      const toolsAnswer = (await ask(`${s.askTools}[claude] `)).trim() || "claude";
      cfg.tools = toolsAnswer.split(/[,\s]+/).filter((x) => TOOL_IDS.includes(x));
      const missing = cfg.tools.filter((id) => !TOOLS[id].detect().installed);
      if (missing.length && (await ask(`${s.askInstall}(${missing.join(", ")}) `)).trim().toLowerCase() === "y") {
        for (const id of missing) installTool(id);
      }
    } else {
      cfg.model = cfg.model || catalogue[0];
      cfg.tools = cfg.tools.length ? cfg.tools : ["claude"];
    }
    saveConfig(cfg);
    await configureTools(cfg, cfg.tools, flags);
    if (Object.keys(cfg.mcpServers).length) {
      for (const r of syncMcp(cfg, cfg.tools, { dryRun: dryRunOf(flags) })) {
        console.log(`✓ MCP → ${r.tool}: ${r.path}`);
        if (r.snippet) console.log(r.snippet);
      }
    }
    console.log(`\n${s.done}`);
  } finally { rl.close(); }
}

async function doctor(cfg, flags = {}) {
  const { openaiBase, anthropicBase } = endpoints(cfg);
  const rows = [];
  const major = Number(process.versions.node.split(".")[0]);
  rows.push([major >= 18, `Node ${process.versions.node} (needs ≥18)`]);
  rows.push([Boolean(cfg.apiKey), `API key ${maskKey(cfg.apiKey)} (plan: ${PLANS[cfg.plan].label})`]);
  rows.push([true, `OpenAI base: ${openaiBase} · Anthropic base: ${anthropicBase}`]);
  const { ok, status, models, error } = await fetchModels(cfg);
  rows.push([ok, ok ? `Endpoint reachable, ${models.length} models for this key`
                     : `Endpoint check failed (${status ? `HTTP ${status}` : error || "network"}) — wrong key, wrong plan, or ai→api cutover? Try \`gcat-helper auth --plan api\`.`]);
  if (flags.probe && cfg.apiKey) {
    // /v1/models can succeed while inference rejects the key (panel vs
    // engine auth layers) — only a real completion proves the key works.
    const model = cfg.model || rankModels(models)[0] || FALLBACK_MODELS[0];
    try {
      const res = await fetch(`${openaiBase}/chat/completions`, {
        method: "POST",
        headers: { Authorization: `Bearer ${cfg.apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ model, messages: [{ role: "user", content: "ping" }], max_tokens: 1 }),
        signal: AbortSignal.timeout(60000),
      });
      rows.push([res.ok, res.ok ? `Inference probe OK (${model})`
        : `Inference probe failed (HTTP ${res.status}, model ${model}) — key accepted by /models but rejected for inference? Check key entitlement/sync on the panel.`]);
    } catch (err) { rows.push([false, `Inference probe error: ${err.cause?.code || err.message}`]); }
  }
  for (const id of TOOL_IDS) {
    const tool = TOOLS[id]; const det = tool.detect();
    rows.push([det.installed, `${tool.label}: ${det.installed ? det.version || det.path : "not installed"}${tool.isConfigured() ? " · G-CAT configured ✓" : ""}`]);
  }
  for (const [good, line] of rows) console.log(`${good ? "✓" : "✗"} ${line}`);
  if (rows.some(([good]) => !good)) process.exitCode = 1;
}

export async function main(argv = process.argv.slice(2)) {
  const { flags, positional } = parseArgs(argv);
  const cfg = loadConfig();
  if (flags.lang) cfg.lang = flags.lang === "fa" ? "fa" : "en";
  const [cmd, ...rest] = positional;

  switch (cmd) {
    case undefined: return wizard(cfg, flags);
    case "help": case "--help": case "-h": console.log(HELP); return;
    case "auth": {
      if (flags.plan) {
        if (!PLANS[flags.plan]) { console.error(`Unknown plan: ${flags.plan} (current | api)`); process.exitCode = 1; return; }
        cfg.plan = String(flags.plan);
      }
      if (flags["base-url"]) cfg.baseUrlOverride = String(flags["base-url"]);
      if (rest[0]) cfg.apiKey = rest[0];
      saveConfig(cfg);
      console.log(`✓ Saved. Plan: ${PLANS[cfg.plan].label} · key: ${maskKey(cfg.apiKey)}`);
      if (cfg.tools.length) await configureTools(cfg, cfg.tools, flags); // re-load plan into tools
      return;
    }
    case "status": {
      const { openaiBase, anthropicBase, panelUrl } = endpoints(cfg);
      console.log(`Plan: ${PLANS[cfg.plan].label}\nPanel: ${panelUrl}\nOpenAI base: ${openaiBase}\nAnthropic base: ${anthropicBase}\nKey: ${maskKey(cfg.apiKey)}\nModel: ${cfg.model || "(auto)"}${cfg.smallModel ? ` · small: ${cfg.smallModel}` : ""}\nTools: ${cfg.tools.join(", ") || "(none configured)"}\nMCP servers: ${Object.keys(cfg.mcpServers).join(", ") || "(none)"}`);
      return;
    }
    case "models": {
      if (!requireKey(cfg)) return;
      const { ok, status, models } = await fetchModels(cfg);
      if (!ok) { console.error(`Could not list models (HTTP ${status || "network"}).`); process.exitCode = 1; return; }
      console.log(rankModels(models).join("\n") || "(no models returned)");
      return;
    }
    case "tools":
      for (const id of TOOL_IDS) {
        const tool = TOOLS[id]; const det = tool.detect();
        console.log(`${det.installed ? "✓" : "·"} ${id.padEnd(9)} ${tool.label}${det.version ? ` — ${det.version}` : ""}${tool.isConfigured() ? " · G-CAT ✓" : ""}`);
      }
      return;
    case "install":
      for (const id of rest) { const r = installTool(id, { dryRun: dryRunOf(flags) }); console.log(`${r.dryRun ? "[dry-run]" : r.ok ? "✓" : "✗"} ${r.command}`); if (r.ok === false) process.exitCode = 1; }
      return;
    case "configure": {
      if (!requireKey(cfg)) return;
      await configureTools(cfg, rest.length ? rest : cfg.tools, flags);
      return;
    }
    case "unconfigure":
      for (const id of rest) {
        if (!TOOLS[id]) { console.error(`Unknown tool: ${id}`); process.exitCode = 1; continue; }
        const r = TOOLS[id].unconfigure({ dryRun: dryRunOf(flags) });
        console.log(`✓ Removed G-CAT from ${TOOLS[id].label}: ${r.path}`);
        cfg.tools = cfg.tools.filter((x) => x !== id);
      }
      if (!dryRunOf(flags)) saveConfig(cfg);
      return;
    case "mcp": {
      const [sub, name] = rest;
      if (sub === "list" || !sub) {
        const entries = Object.entries(cfg.mcpServers);
        console.log(entries.length ? entries.map(([n, s]) => `${n}: ${s.type === "remote" ? s.url : [s.command, ...(s.args || [])].join(" ")}`).join("\n") : "(no MCP servers — add one: gcat-helper mcp add <name> --command <cmd> | --url <url>)");
      } else if (sub === "add" && name) {
        cfg.mcpServers[name] = normalizeServer({
          command: flags.command, url: flags.url,
          args: flags.args ? String(flags.args).split(/\s+/) : [],
        });
        saveConfig(cfg);
        console.log(`✓ MCP server "${name}" saved. Sync it with \`gcat-helper mcp sync\`.`);
      } else if (sub === "remove" && name) {
        delete cfg.mcpServers[name]; saveConfig(cfg);
        console.log(`✓ Removed "${name}" from the registry (tool configs keep their copy until you edit them).`);
      } else if (sub === "sync") {
        for (const r of syncMcp(cfg, cfg.tools.length ? cfg.tools : TOOL_IDS, { dryRun: dryRunOf(flags) })) {
          console.log(`✓ MCP → ${r.tool}: ${r.path}${r.backup ? ` (backup: ${r.backup})` : ""}`);
          if (r.snippet) console.log(`  Add to Codex config.toml:\n${r.snippet}`);
        }
      } else { console.error("Usage: gcat-helper mcp list|add <name> --command CMD|--url URL|remove <name>|sync"); process.exitCode = 1; }
      return;
    }
    case "doctor": return doctor(cfg, flags);
    case "env": {
      if (!requireKey(cfg)) return;
      const { openaiBase, anthropicBase } = endpoints(cfg);
      console.log(`export GCAT_API_KEY="${cfg.apiKey}"\nexport OPENAI_BASE_URL="${openaiBase}"\nexport OPENAI_API_KEY="${cfg.apiKey}"\nexport ANTHROPIC_BASE_URL="${anthropicBase}"\nexport ANTHROPIC_AUTH_TOKEN="${cfg.apiKey}"${cfg.model ? `\nexport ANTHROPIC_MODEL="${cfg.model}"` : ""}`);
      return;
    }
    default:
      console.error(`Unknown command: ${cmd}\n\n${HELP}`); process.exitCode = 1;
  }
}
