# G-CAT Coding Helper

Manage Claude Code, Codex, OpenCode, Crush and Factory Droid from one terminal. The helper also manages MCP servers, Claude plugins and recoverable configuration changes.

[راهنمای فارسی](https://github.com/G-CAT-Devs/coding-helper/blob/v1.2.0/README.fa.md) · [Compact layout](https://github.com/G-CAT-Devs/coding-helper/blob/v1.2.0/docs/persian-default/setup54.png) · [Terminal gallery](https://github.com/G-CAT-Devs/coding-helper/tree/v1.2.0/docs/persian-default)

![G-CAT dashboard](https://raw.githubusercontent.com/G-CAT-Devs/coding-helper/v1.2.0/docs/persian-default/dashboard80.png)

## Start

Use Node.js 18 or newer. Run `npx @g-cat/coding-helper` or install globally with `npm install -g @g-cat/coding-helper`. Both `gcat-helper` and `gchelper` open the dashboard. From a checkout run `npm ci` and `npm start`.

First launch opens gateway selection in Persian compatibility mode. Existing users go straight to the dashboard. **Version 1.2.0 resets language and rendering once**, including previously saved English and native Persian settings. The next configuration save records this migration. Account and tool settings are preserved.

Press **E / ث** for English just for this session. Choose **Persian and RTL → English (save)** or run `gcat-helper lang set en` to keep English. Use `--lang en` or `--lang fa` for a single invocation. Choose `gcat-helper lang render native` for a terminal with native shaping. Both `lang set fa` and `lang reset` restore Persian compatibility. `lang calibrate` compares the two renderers. An outstanding display repair prompts for a one-time readability check.

Use the arrows to navigate, Enter to confirm, Space to toggle, / to filter, Esc to return and PgUp/PgDn to scroll. Shortcuts stay inactive while entering text. JSON, CLI syntax and automation remain unchanged.

## Persian compatibility doctor

Press **F / ب** on the dashboard or gateway screen if you see question marks, boxes or garbled text. Use **T / ف** to type سلام and **E** for English. Pick the readable native or compatibility line. The helper remembers the choice for that terminal. Use **P** or **ح** to include OpenCode. In the repair preview use F to include display problems and T for keyboard problems. Review every proposed change with PgDn before selecting **Apply listed repairs**.

```sh
gcat-helper doctor persian --json
gcat-helper doctor persian --symptom loss --dry-run
gcat-helper doctor persian --fix --tool opencode
gcat-helper doctor persian --undo <repair-id>
gcat-helper lang calibrate
```

Use `loss` for question marks, `boxes` for missing glyphs, `garbled` for decoding errors or `order` for direction. Visual results require a reader. Code page checks cannot recover text already replaced by question marks. Restart after a font or PATH change, then type fresh text. For a PowerShell pipeline, run this in the shell that starts the program if needed.

```powershell
chcp 65001
[Console]::InputEncoding = [Console]::OutputEncoding = $OutputEncoding = [System.Text.UTF8Encoding]::new($false)
```

Local Windows Terminal and VS Code on Windows support per-user repairs. The helper can add the bundled [DejaVu Sans Mono 2.37](https://github.com/dejavu-fonts/dejavu-fonts/releases/tag/version_2_37) fallback ([license](assets/LICENSE)), adjust an identified profile and optionally add Persian Standard. VS Code User settings affect all integrated terminals in the profile. Select the font manually for ambiguous, custom or remote profiles. On macOS or Linux check `locale charmap`, choose an installed UTF-8 locale and pick a Persian-capable font on the local terminal host.

Diagnostics require no key. The optional npm install of OpenCode 2.7.0 needs connectivity or a populated cache. Use interactive confirmation for upgrades, keyboard changes and private user PATH setup. Only run `--fix --yes` for a reviewed plan. The doctor never changes the Windows system locale. Console encoding is session-specific. Closing the session resets it. Undo from the same profile before other changes. Review tracked actions with `--undo <repair-id> --dry-run`. Keep the printed ID. A changed file or setting may block undo. Restoring an older npm version may require network access.

## Which models will I see?

The helper shows the active gateway catalogue. Each tool receives only the subset verified for its protocol and tool calls. This candidate ships with **no pre-approved model IDs** pending real gateway qualification. Existing unverified settings stay in place until reviewed. New setup offers verification or skipping a tool. Skipping all tools still lets you save the account. A tool's own entries and organization policies remain in effect.

1. Open Models → Browse and verify, or run `gcat-helper models --tool opencode`. Pick an ID returned by your gateway.
2. For an unverified model, confirm the one-request test only if you agree to possible charges. The CLI equivalent is `gcat-helper models verify --tool opencode --model <id> --allow-billable`. The test requests a streamed, synthetic tool call and never executes it. It checks one protocol shape. Real sessions, prices, quotas and future access can differ.
3. Verify primary and lightweight selections as applicable. Run `gcat-helper configure opencode --model <id>` for first setup or `gcat-helper models sync --tool opencode` to refresh an existing selector. Omit the tool to refresh all eligible tools. Bulk sync lists skipped tools and leaves their files alone when a required model is missing or unverified. Restart the client and use its selector.

| Tool | Select a verified model |
|---|---|
| OpenCode v1/v2 | `/models` under G-CAT |
| Claude Code 2.1.242+ | `/model` using custom picker rows |
| Codex CLI 0.134+ | `codex --profile gcat` then `/model`, or `gcat-helper launch codex` |
| Crush | Ctrl+L |
| Factory Droid | `/model` under Custom Models, after Factory sign-in. Check loaded IDs with `droid exec --help`. |

Selectors show the last applied list. The public gateway cannot currently supply a verified per-tool feed, so automatic unfiltered discovery stays off. New Codex setups use a separate profile and local catalogue. The first verified migration restores helper-owned main Codex settings to their prior values.

Use `models --offline` to see the last saved list and age. The cache and local tests are specific to the gateway and key. A plain `models` lookup remains read-only. Use `models sync` to save a fresh list, or `launch opencode --refresh-models` to synchronize before starting. A failed refresh leaves files unchanged. Plain launch uses existing settings. Offline lists cannot authorize new setup.

## One-click Persian for OpenCode

With the npm installation of **OpenCode 2.7.0**, press **P** (or **ح** on the Persian keyboard) on the first screen or dashboard. You can also choose **Enable Persian in OpenCode** under Tools → OpenCode. This applies to all your OpenCode projects. Restart `opencode` normally or use your existing helper launcher. Setup works offline without a G-CAT account. It leaves provider, model and credential settings alone.

The helper installs its bundled display plugin in the private helper directory and asks for natural Iranian Persian explanations. Explicit language requests take precedence. The plugin redraws Persian text in the prompt, submitted messages and streamed replies. It keeps the original text in OpenCode, including code blocks, identifiers and commands. For logical Unicode use OpenCode's built-in copy actions. A terminal's own screen selection may copy displayed forms. Font spacing can leave gaps between letters, particularly in Windows Terminal.

```sh
gcat-helper persian enable opencode --dry-run
gcat-helper persian enable opencode --yes
gcat-helper persian status opencode
gcat-helper persian doctor opencode
gcat-helper persian disable opencode --yes
```

Inside OpenCode, use `/gcat-rtl` to check the sample and `/gcat-rtl off` or `/gcat-rtl on` to change rendering for one session. The helper reports the installed configuration. Check the actual display in your terminal. Unsupported OpenCode versions pause rendering. Run the doctor after upgrading. Older npm 2.x installations can choose a separate update from the helper.

Enabling replaces a matching helper-managed legacy RTL entry and saves a private backup. Disable removes the managed plugin and the reply preference it added. Independently enabled replies remain. To reinstate your old plugin, restore the original backup. Review conflicting or externally edited settings before retrying. See [visual checks and remaining limitations](docs/rtl/README.md).

## Advanced language settings

The **Persian, RTL and language** menu controls three separate preferences. `gcat-helper language replies fa --tool claude` asks for natural Iranian Persian explanations with literal code, commands and logs. Replace `fa` with `off` to undo. These personal instructions affect all projects in that client. The helper uses a Claude rule, a private OpenCode instructions file, marked sections in personal Crush and Droid guidance, or the G-CAT Codex profile. It never edits project instructions. Individual models may ignore preferences.

Under **Advanced RTL plugins**, OpenCode 2 users can still opt into [opencode-rtl 1.0.0](https://github.com/razavioo/opencode-rtl) with `gcat-helper rtl enable opencode` or supply `--local <built-directory>` for [opencode-rtl-fa](https://github.com/mortezahonar/opencode-rtl-fa). These third-party plugins can read conversations and rewrite assistant streams. They leave the live composer unchanged. Keep only one RTL plugin active. Review with `--dry-run` and use `--yes` only for trusted automation. `gcat-helper rtl disable opencode` removes the managed entry. Plugin downloads and user-installed copies are independent of configuration rollback.

The wizard previews global changes. Installing tools with npm, registering marketplaces and managing plugins are separate operations with their own prompts. They are outside configuration rollback.

## Gateway selection

| Preset | API base URL | Purpose |
|---|---|---|
| `current` | `https://ai.gcat.ir/v1` | Legacy compatibility, unchanged default |
| `api` | `https://api.gcat.ir/v1` | Canonical API |
| `ir2` | `https://ir2.api.gcat.ir/v1` | Optional IR2 gateway |

To switch to IR2, open **API key and account → Change endpoint → ir2.api.gcat.ir** or run `gcat-helper auth --plan ir2` in a terminal. Check the destination before entering a key. Press Enter with an empty field to reuse the saved key only if you trust that gateway. IR2 may require a different key and offer different models.

A saved custom URL normally takes precedence. If it conflicts with an explicit preset, `models verify` and `doctor --probe` stop before sending a request. Use `--clear-base-url` with the preset for that check, or omit `--plan` to keep the custom gateway.

The helper checks the destination catalogue before saving. Keep available selections, replace unavailable models and choose **No small model** or **Use global model** to clear a stale selection. You may also see saved overrides for inactive clients. Resolving one does not enable that client. Review the changes and confirm once to update the active account and all managed clients together. Cancel to keep the previous settings. Reopen your clients after applying.

A custom `--base-url` stays active until explicitly cleared. If a different custom URL is saved, use `gcat-helper auth --plan ir2 --clear-base-url` to replace it. The helper refuses an ambiguous IR2 request before sending a key. `gcat-helper status` shows the effective endpoint. If an environment variable overrides a different saved key, unset `GCAT_API_KEY` and `GCAT_KEY` before switching.

For automation, `gcat-helper models --plan ir2` checks the catalogue without saving. Add `--key-stdin` to read a destination key from a pipe. Use `auth --plan ir2 --key-stdin` to save it. If the catalogue has changed, pass `--model <id>`, `--small-model <id>` or `--clear-small-model`, and repeat `--tool-model <tool>=<id>` or `--clear-override <tool>` as needed. Choose IDs from the destination catalogue. A failed validation leaves the account and clients unchanged.

Setup requires a successful catalogue lookup and verification for each managed selection. When switching by CLI, pre-verify destination selections with `models verify --plan ir2 --key-stdin --tool <tool> --model <id> --allow-billable` before `auth`. Only the scoped result and catalogue are saved. `models --details` shows reported context lengths when available. Model listings do not guarantee inference, streaming or a price. The helper does not retry another model, route or billing method after a denial.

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

Factory may require its own sign-in. Choose **G-CAT · model ID** in its model selector. A configured file or successful model listing does not prove inference access. Use `doctor --probe --allow-billable --tool <id>` to send a small, potentially billable test. If the catalogue succeeds and inference returns 401, check account entitlements and gateway key synchronization.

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

Use `configure --model` for tool overrides. Choose global defaults and favorites under Models. For unattended setup, supply `GCAT_API_KEY` and use `--yes --tool codex`. Without a selection unattended setup uses previously configured tools or Claude Code. The original piped setup accepts one answer per line for language, plan (1 for compatibility, 2 for API, 3 for IR2), key if needed, model and comma-separated tools.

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

Run `npm ci`, `npm run lint`, `npm run typecheck`, `npm test` and `npm run smoke`. Smoke packs the candidate and installs it into disposable prefixes alongside registry copies of v1.0.0, v1.0.2, v1.0.3, v1.1.0 and both 1.2.0 previews. See [routing](https://github.com/G-CAT-Devs/coding-helper/blob/v1.2.0/docs/ROUTING.md) and [release verification](https://github.com/G-CAT-Devs/coding-helper/blob/v1.2.0/docs/RELEASING.md).

MIT © G-CAT
