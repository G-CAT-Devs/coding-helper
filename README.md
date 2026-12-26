# G-CAT Coding Tool Helper

**One key, every coding tool.** Coding Tool Helper is a companion that loads
your [G-CAT](https://gcat.ir) plan into your favourite coding tools: run it,
follow the on-screen guidance, and it installs tools, configures your plan,
and manages MCP servers for you.

```bash
# Run directly in the terminal (Node.js ≥ 18)
npx @g-cat/coding-helper

# Or install globally for frequent use
npm install -g @g-cat/coding-helper
gcat-helper
```

Get an API key at [ai.gcat.ir](https://ai.gcat.ir) — one OpenAI-compatible
endpoint and one key for Claude, GPT, Gemini, DeepSeek and more.

## What the wizard does

1. Choose UI language — English / فارسی
2. Choose endpoint — current (`ai.gcat.ir`) or target (`api.gcat.ir`)
3. Enter your G-CAT API key (stored only in `~/.gcat-helper/config.json`, mode `0600`)
4. Pick a model from the live catalogue (`GET /v1/models`)
5. Pick tools to manage — missing ones can be auto-installed via npm
6. Load the plan into each tool (existing config is merged, never overwritten;
   a timestamped backup is saved next to every edited file)
7. Optionally sync MCP servers into the tools

## Supported tools

| Tool | Config written | How G-CAT is loaded |
|---|---|---|
| **Claude Code** | `~/.claude/settings.json` | `ANTHROPIC_BASE_URL` + `ANTHROPIC_AUTH_TOKEN` + model env |
| **Codex** | `~/.codex/config.toml` | `[model_providers.gcat]` block, key from `GCAT_API_KEY` |
| **OpenCode** | `~/.config/opencode/opencode.json` | `provider.gcat` (`@ai-sdk/openai-compatible`) |

Any other OpenAI/Anthropic-compatible tool: `gcat-helper env` prints the
shell exports to paste.

## Commands

```bash
gcat-helper                          # interactive wizard
gcat-helper auth <key>               # save key and (re)load it into configured tools
gcat-helper auth --plan api          # switch ai.gcat.ir → api.gcat.ir (cutover, no reinstall)
gcat-helper status                   # plan, masked key, model, tools, MCP servers
gcat-helper models                   # models available to your key
gcat-helper tools                    # detect installed tools
gcat-helper install claude codex     # npm-install missing tools
gcat-helper configure claude opencode --model <model> [--dry-run]
gcat-helper unconfigure claude       # remove G-CAT keys (backups kept)
gcat-helper mcp add <name> --command <cmd> --args "<args>"   # or --url <url>
gcat-helper mcp list | remove <name> | sync
gcat-helper doctor                   # health check — run this first when something breaks
gcat-helper env                      # shell exports for generic tools
```

The key can also come from the `GCAT_API_KEY` environment variable; in that
case it is never written to disk.

## Routing

Today the public API is `https://ai.gcat.ir/v1`. The target architecture
moves the panel to `panel.gcat.ir` and makes `https://api.gcat.ir/v1` the
sole public LLM endpoint. The helper ships both as named plans, so the
cutover is one command — see [docs/ROUTING.md](docs/ROUTING.md).

## Development

```bash
npm test          # zero-dependency, Node ≥ 18, node:test
node bin/gcat-helper.mjs doctor
```

Releasing to npm: [docs/RELEASING.md](docs/RELEASING.md).

## License

MIT © G-CAT
