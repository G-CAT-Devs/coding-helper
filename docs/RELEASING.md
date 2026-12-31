# Reviewing a candidate

For the 1.2.0 release candidate, install the locally built `g-cat-coding-helper-1.2.0.tgz`. Package tests authorize synthetic verification only on a loopback server. Confirm changes to the Codex profile, the OpenCode plugin entry and each personal instructions file before applying. On downgrade, restore transactions in reverse order before reinstalling `@g-cat/coding-helper@1.1.0`. Old releases cannot manage these new files. Verify client pickers in isolated homes before promoting the candidate. Check that a pre-1.2 profile opens in Persian compatibility mode once, that E is session-only and that an explicit saved change survives restart.

1. From a clean checkout run `npm ci`, `npm run lint`, `npm run typecheck`, `npm test`, `npm audit` and `npm run smoke`. Smoke compiles, packs without a second build, checks the file list and prints the tarball integrity. It installs the tarball in temporary prefixes, checks both shims, upgrades digest-checked npm v1.0.0, v1.0.2, v1.0.3 and v1.1.0 fixtures, repeats setup, restores transactions in reverse and verifies the previous settings by digest before downgrading. The registry must be reachable. Its only gateway is loopback.
2. Inspect `npm pack --dry-run` and the changelog. Verify all matrix jobs, including macOS. Check annotations and step counts on cancelled jobs. Runner acquisition failures leave coverage outstanding.
3. In isolated profiles test the dashboard at 120×40, 80×24 and 54×20, English, native and compatibility Persian, resize, filtering, interrupted input, masking and no color. Confirm the MCP and Claude plugin lifecycle after clearing the temporary npx cache. A pre-existing marketplace at a different location requires manual review with `claude plugin marketplace list`.
4. Follow [routing](ROUTING.md). Require authorization and a dedicated test account before any real inference. Record separate results for each gateway and client, including Codex SSE, denied access and model context limits. A model listing does not qualify a live protocol. Record only sanitized evidence. Keep the compatibility default until an approved migration notice and successful checks.
5. For a separately approved release, check the version and lockfile together, date the changelog, audit release notes and confirm trusted publishing for this repository and workflow. Matching vX.Y.Z-rc.N tags publish to `next`. Stable vX.Y.Z tags publish to `latest` after [visual review](rtl/README.md) and separate approval. It runs the checks and publishes the smoke-tested archive via OIDC with provenance.

## Native client checks

Use isolated homes, a loopback server, a dummy key and synthetic IDs. Include a nested ID such as `vendor/family/model:free`. Confirm the picker and the exact ID, Bearer credential, route and streaming flag seen by the mock. Return a short synthetic text response. Some clients issue extra requests for titles or summaries. Keep those on loopback too.

| Tool | Inspect | Exercise |
|---|---|---|
| OpenCode | `/models` | `opencode --standalone run` with a short prompt |
| Claude Code | `/model` | `claude -p` with a short prompt |
| Codex | `codex --profile gcat` and `/model` | `codex --profile gcat exec` with a short prompt |
| Crush | Ctrl+L | `crush run` with a short prompt |
| Droid | `droid exec --help` lists loaded custom IDs | `droid doctor --checks config --json` validates the files. Check `/model` separately in an authenticated test session. |

Check individual results for skips. Factory's `custom-models` diagnostics can send paid requests and require a trusted folder. Keep them out of unattended package tests. Record the exact client versions and distinguish native parsing, mock turns and live gateway evidence in the PR.

## Local upgrade and recovery

Install the reviewed artifact with `npm install -g ./g-cat-coding-helper-1.2.0.tgz` or use a temporary npm prefix. Inspect `status`, run `models --details` and preview `configure <tool> --dry-run` before applying. Record the backup ID. Unconfigure removes managed tool fields. Disable managed MCP servers separately.

To undo a transaction, preview `gcat-helper backup restore <id> --dry-run` and rerun with `--yes` after inspecting affected paths. Restore in reverse order. Protect backups like keys. They can reinstate older credentials and overwrite later edits. Version 1.0.3 supports the `ir2` preset. Versions through 1.0.2 cannot load it. Before downgrading, restore the pre-switch backup or switch back to `api` or `current` using an appropriate key. To keep IR2 on v1.0.2, first run `gcat-helper auth --plan api --base-url https://ir2.api.gcat.ir/v1` in v1.0.3 to store it as a custom URL. Then run `npm install -g @g-cat/coding-helper@1.0.2`. Rollback does not change installed clients, plugins, shell variables or server keys.
