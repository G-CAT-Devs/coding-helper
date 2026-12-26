# G-CAT Coding Helper

Manage Claude Code, Codex, OpenCode, Crush and Factory Droid from one terminal. The helper also manages MCP servers, Claude plugins and recoverable configuration changes.

[راهنمای فارسی](https://github.com/G-CAT-Devs/coding-helper/blob/main/README.fa.md) · [Compact layout](https://github.com/G-CAT-Devs/coding-helper/blob/main/docs/compact.png) · [Persian calibration](https://github.com/G-CAT-Devs/coding-helper/blob/main/docs/persian.png)

![G-CAT dashboard](https://raw.githubusercontent.com/G-CAT-Devs/coding-helper/main/docs/dashboard.png)

## Start

Use Node.js 18 or newer. Run `npx @g-cat/coding-helper` or install globally with `npm install -g @g-cat/coding-helper`. Both `gcat-helper` and `gchelper` open the dashboard. From a checkout run `npm ci` and `npm start`.

First launch guides you through language, endpoint, key, models and tools. Use arrows to navigate, Enter to confirm, Space to toggle, / to filter, Esc to return and PgUp/PgDn to scroll details. Press ? for help. English is the default. Choose Persian to compare native and compatibility rendering. Use `gcat-helper lang set en` to recover an unreadable display.

The wizard previews global changes. Installing tools with npm, registering marketplaces and managing plugins are separate operations with their own prompts. They are outside configuration rollback.

## Credentials and models

Get a key at [G-CAT](https://ai.gcat.ir). Prefer masked `gcat-helper auth` or pipe a secret manager’s output to `gcat-helper auth --key-stdin`. The legacy positional key can appear in history. Shell exports from `gcat-helper env` contain plaintext secrets.

The helper reads `GCAT_API_KEY`, then `GCAT_KEY`, then the saved key. An environment override is never copied into settings. Interactive key entry saves plaintext in `~/.gcat-helper/config.json` after approval. Keep the helper directory private. It also holds the catalogue, managed settings, prior values and backups, which can include older credentials. Files are created with mode 0600 on POSIX. Windows uses inherited filesystem permissions. `GCAT_HELPER_HOME` relocates helper data only.

Use `gcat-helper launch <tool>` to provide the saved key just to the child process. For standalone launches, set the relevant variable in the tool's environment. Claude can also store a plaintext copy with explicit approval or `--save-in-claude`.

| ID | Client | Standalone variable | Protocol |
|---|---|---|---|
| claude | Claude Code | ANTHROPIC_AUTH_TOKEN | Messages |
| codex | Codex | GCAT_API_KEY | Responses |
| opencode | OpenCode v1/v2 | GCAT_API_KEY | Chat Completions |
| crush | Crush | GCAT_API_KEY | Chat Completions |
| droid | Factory Droid | GCAT_API_KEY | Chat Completions |

Factory may require its own sign-in. Choose **G-CAT (managed)** in its model selector. A configured file or successful model listing does not prove inference access. Use `doctor --probe --tool <id>` to send a small, potentially billable test. If the catalogue succeeds and inference returns 401, check account entitlements and gateway key synchronization.

## Commands

```sh
gcat-helper init
gcat-helper enter codex
gcat-helper lang show
gcat-helper auth --plan api
gcat-helper auth reload claude
gcat-helper auth revoke
gcat-helper status --json
gcat-helper models --search gcat
gcat-helper tools
gcat-helper install claude codex opencode crush droid
gcat-helper configure codex --model gcat-1-chiron --dry-run
gcat-helper unconfigure codex
gcat-helper doctor
gcat-helper launch claude
gcat-helper backup list
gcat-helper backup restore <id> --dry-run
gcat-helper backup restore <id> --yes
```

Use `configure --model` for tool overrides. Choose global defaults and favorites under Models. For unattended setup, supply `GCAT_API_KEY` and use `--yes --tool codex`. Without a selection unattended setup uses previously configured tools or Claude Code. The original piped setup accepts one answer per line for language, plan, key if needed, model and comma-separated tools.

Use `--dry-run` to preview file changes. Conflicts require a separate confirmation or `--force`. Malformed files are rejected. Each applied transaction gets a backup ID. Restoring it replaces affected files and may reinstate credentials. `auth revoke` forgets the local key and disconnects managed Claude settings. It cannot revoke a server-side credential or erase previous backups.

## MCP and Claude plugins

```sh
gcat-helper mcp add example --command node --args '["my server.mjs"]'
gcat-helper mcp add docs --url https://mcp.context7.com/mcp
gcat-helper mcp list
gcat-helper mcp sync --tool opencode --dry-run
gcat-helper mcp enable docs
gcat-helper mcp disable docs
gcat-helper mcp remove docs
gcat-helper plugins register gcat
gcat-helper plugins register official
gcat-helper plugins list
gcat-helper plugins install gcat-setup@gcat-coding-plugins
```

MCP add updates the registry. Sync writes to the selected or configured tools. Enable, disable and remove also synchronize the affected server. Headers and environment maps accept JSON using `--headers` and `--env`. Sensitive values are stored as plaintext. Only run trusted servers and plugins.

The bundled G-CAT marketplace contains setup, diagnostics, models and MCP skills. Registering it copies files to a versioned location under the helper directory. Use the plugin ID with `enable`, `disable`, `update` or `uninstall`. Claude Code handles plugin installation and permissions.

## Development

Run `npm test` to build TypeScript and run isolated tests, then `npm pack --dry-run` to inspect the distribution. See [routing](docs/ROUTING.md) and [release verification](docs/RELEASING.md).

MIT © G-CAT
