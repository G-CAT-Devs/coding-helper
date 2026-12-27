# G-CAT Coding Helper

Manage Claude Code, Codex, OpenCode, Crush and Factory Droid from one terminal. The helper also manages MCP servers, Claude plugins and recoverable configuration changes.

[راهنمای فارسی](https://github.com/G-CAT-Devs/coding-helper/blob/main/README.fa.md) · [Compact layout](https://github.com/G-CAT-Devs/coding-helper/blob/main/docs/compact.png) · [Persian calibration](https://github.com/G-CAT-Devs/coding-helper/blob/main/docs/persian.png)

![G-CAT dashboard](https://raw.githubusercontent.com/G-CAT-Devs/coding-helper/main/docs/dashboard.png)

## Start

Use Node.js 18 or newer. Run `npx @g-cat/coding-helper` or install globally with `npm install -g @g-cat/coding-helper`. Both `gcat-helper` and `gchelper` open the dashboard. From a checkout run `npm ci` and `npm start`.

First launch guides you through language, endpoint, key, models and tools. Use arrows to navigate, Enter to confirm, Space to toggle, / to filter, Esc to return and PgUp/PgDn to scroll details. Press ? for help. English is the default. Choose Persian to compare native and compatibility rendering. Use `gcat-helper lang set en` to recover an unreadable display.

The wizard previews global changes. Installing tools with npm, registering marketplaces and managing plugins are separate operations with their own prompts. They are outside configuration rollback.

## Gateway selection

The canonical API is `https://api.gcat.ir/v1`. Existing and fresh installations retain the `current` compatibility route at `https://ai.gcat.ir/v1` pending authenticated cutover checks. Run `gcat-helper models --plan api --clear-base-url` to check the canonical catalogue without changing files. Run `gcat-helper auth --plan api` to opt in. A trusted `--base-url` takes precedence until explicitly cleared with `--clear-base-url`. Review the effective URL with `status` before sending a key. The plan selects a host only.

Setup now requires a successful catalogue lookup and a listed ID. `models --details` shows reported context lengths when available. Model listings do not guarantee inference, streaming or a price. The helper does not retry another model, route or billing method after a denial.

## Credentials and models

Get a key at [G-CAT Panel](https://panel.gcat.ir). Prefer masked `gcat-helper auth` or pipe a secret manager’s output to `gcat-helper auth --key-stdin`. The legacy positional key can appear in history. Shell exports from `gcat-helper env` contain plaintext secrets.

The helper reads `GCAT_API_KEY`, then `GCAT_KEY`, then the saved key. An environment override is never copied into settings. Interactive key entry saves plaintext in `~/.gcat-helper/config.json` after approval. Keep the helper directory private. It also holds the catalogue, managed settings, prior values and backups, which can include older credentials. Files are created with mode 0600 on POSIX. Windows uses inherited filesystem permissions. `GCAT_HELPER_HOME` relocates helper data only.

Use `gcat-helper launch <tool>` to provide the saved key to the child process. For standalone launches, set the relevant variable in the tool's environment. Claude can also store a plaintext copy with explicit approval or `--save-in-claude`.

| ID | Client | Standalone variable | Protocol |
|---|---|---|---|
| claude | Claude Code | ANTHROPIC_AUTH_TOKEN | Messages |
| codex | Codex | GCAT_API_KEY | Responses |
| opencode | OpenCode v1/v2 | GCAT_API_KEY | Chat Completions |
| crush | Crush | GCAT_API_KEY | Chat Completions |
| droid | Factory Droid | GCAT_API_KEY | Chat Completions |

Factory may require its own sign-in. Choose **G-CAT (managed)** in its model selector. A configured file or successful model listing does not prove inference access. Use `doctor --probe --allow-billable --tool <id>` to send a small, potentially billable test. If the catalogue succeeds and inference returns 401, check account entitlements and gateway key synchronization.

### OpenCode asks for the key again

Saving a key in the helper does not set `GCAT_API_KEY` in your shell. Run `gcat-helper launch opencode` to use the saved key without making another copy. With detected OpenCode 2.6 and later 2.x versions the launcher uses [a private server](https://opencode.ai/docs/cli/#background-service) so a running service cannot reuse an old environment.

To run `opencode` directly, choose **OpenCode → Apply or refresh → Use saved key for direct opencode launches** or run `gcat-helper configure opencode --save-in-opencode`. This requires a helper-saved key and no environment override. It creates a plaintext copy in `~/.gcat-helper/opencode.key` and puts a [file reference](https://opencode.ai/docs/config/#files) in the provider settings. Keep the helper directory private. Reopen OpenCode and select a G-CAT model. You can skip `/connect`. A file reference may not appear in `opencode auth list`. An existing OpenCode login or server environment can take priority.

Changing the key through `gcat-helper auth` refreshes the copy. To remove it and keep the provider, run `gcat-helper configure opencode --no-save-in-opencode`. Reconfiguring OpenCode with an environment key also returns to environment mode. To remove the provider and copy together, use `gcat-helper unconfigure opencode`. Independent OpenCode logins are untouched.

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
gcat-helper update codex
gcat-helper configure codex --model gcat-1-chiron --dry-run
gcat-helper unconfigure codex
gcat-helper doctor
gcat-helper launch claude
gcat-helper backup list
gcat-helper backup restore <id> --dry-run
gcat-helper backup restore <id> --yes
```

Install skips clients already on PATH. Use `update` for current npm packages and the original installer for native installations or OpenCode v1. Unconfigure removes managed tool settings. MCP servers and installed binaries have separate lifecycles.

Use `configure --model` for tool overrides. Choose global defaults and favorites under Models. For unattended setup, supply `GCAT_API_KEY` and use `--yes --tool codex`. Without a selection unattended setup uses previously configured tools or Claude Code. The original piped setup accepts one answer per line for language, plan, key if needed, model and comma-separated tools.

Use `--dry-run` to preview file changes. Conflicts require a separate confirmation or `--force`. Malformed files are rejected. Each applied transaction gets a backup ID. Restoring it replaces affected files and may reinstate credentials. `auth revoke` forgets the local key, disconnects managed Claude settings and removes the managed OpenCode provider if it uses the private key file. It cannot revoke a server-side credential or erase previous backups.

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

Run `npm ci`, `npm run lint`, `npm run typecheck`, `npm test` and `npm run smoke`. Smoke packs the candidate and installs it into disposable prefixes alongside a registry copy of v1.0.0. See [routing](https://github.com/G-CAT-Devs/coding-helper/blob/main/docs/ROUTING.md) and [release verification](https://github.com/G-CAT-Devs/coding-helper/blob/main/docs/RELEASING.md).

MIT © G-CAT
