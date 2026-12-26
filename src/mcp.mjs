// MCP server management: one registry in ~/.gcat-helper/config.json, synced
// into each configured tool's own MCP config (Claude Code: ~/.claude.json,
// OpenCode: opencode.json "mcp"). Codex reads MCP from config.toml — we print
// the snippet instead of rewriting TOML tables we do not own.
import { homedir } from "node:os";
import { join } from "node:path";
import { writeJsonMerged } from "./config.mjs";

/** Normalise a server spec: { command, args?, env? } or { url, headers? }. */
export function normalizeServer(spec) {
  if (spec.url) return { type: "remote", url: spec.url, ...(spec.headers ? { headers: spec.headers } : {}) };
  if (!spec.command) throw new Error("MCP server needs either --command or --url");
  return { type: "local", command: spec.command, args: spec.args || [], ...(spec.env ? { env: spec.env } : {}) };
}

function claudeShape(server) {
  if (server.type === "remote") return { type: "http", url: server.url, ...(server.headers ? { headers: server.headers } : {}) };
  return { command: server.command, args: server.args || [], ...(server.env ? { env: server.env } : {}) };
}
function opencodeShape(server) {
  if (server.type === "remote") return { type: "remote", url: server.url, enabled: true, ...(server.headers ? { headers: server.headers } : {}) };
  return { type: "local", command: [server.command, ...(server.args || [])], enabled: true, ...(server.env ? { environment: server.env } : {}) };
}

export function syncMcp(cfg, toolIds, opts = {}) {
  const results = [];
  for (const id of toolIds) {
    if (id === "claude") {
      const path = join(homedir(), ".claude.json");
      results.push({ tool: id, ...writeJsonMerged(path, (s) => {
        s.mcpServers = { ...(s.mcpServers || {}) };
        for (const [name, server] of Object.entries(cfg.mcpServers)) s.mcpServers[name] = claudeShape(server);
        return s;
      }, opts) });
    } else if (id === "opencode") {
      const path = join(homedir(), ".config", "opencode", "opencode.json");
      results.push({ tool: id, ...writeJsonMerged(path, (s) => {
        s.mcp = { ...(s.mcp || {}) };
        for (const [name, server] of Object.entries(cfg.mcpServers)) s.mcp[name] = opencodeShape(server);
        return s;
      }, opts) });
    } else if (id === "codex") {
      results.push({ tool: id, path: join(homedir(), ".codex", "config.toml"), snippet: codexSnippet(cfg.mcpServers) });
    }
  }
  return results;
}

export function codexSnippet(servers) {
  return Object.entries(servers).map(([name, s]) => s.type === "remote"
    ? `[mcp_servers.${name}]\nurl = "${s.url}"`
    : `[mcp_servers.${name}]\ncommand = "${s.command}"\nargs = ${JSON.stringify(s.args || [])}`
  ).join("\n\n");
}
