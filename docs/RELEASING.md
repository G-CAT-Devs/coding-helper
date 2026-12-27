# Reviewing a candidate

1. From a clean checkout run `npm ci`, `npm run lint`, `npm run typecheck`, `npm test`, `npm audit` and `npm run smoke`. Smoke compiles, packs without a second build, checks the file list and prints the tarball integrity. It installs the tarball in temporary prefixes, checks both shims, upgrades a digest-checked npm v1.0.0 fixture, repeats setup, restores files and tests a downgrade. The registry must be reachable. Its only gateway is loopback.
2. Inspect `npm pack --dry-run` and the changelog. Verify all matrix jobs, including macOS. Check annotations and step counts on cancelled jobs. Runner acquisition failures leave coverage outstanding.
3. In isolated profiles test the dashboard at 120×40, 80×24 and 54×20, English, native and compatibility Persian, resize, filtering, interrupted input, masking and no color. Confirm the MCP and Claude plugin lifecycle after clearing the temporary npx cache. A pre-existing marketplace at a different location requires manual review with `claude plugin marketplace list`.
4. Follow [routing](ROUTING.md). Require authorization and a dedicated test account before any real inference. Verify both routes and each real client including Codex SSE, denied access and model context limits. Record only sanitized evidence. Keep the compatibility default until an approved migration notice and successful checks.
5. For a separately approved release, update the version and lockfile together, audit release notes and confirm trusted publishing for this repository and workflow. Only a matching stable vX.Y.Z tag can pass the workflow gate. It runs the checks and publishes the smoke-tested archive via OIDC with provenance. Do not tag an RC for publication.

## Local upgrade and recovery

Install the reviewed artifact with `npm install -g ./g-cat-coding-helper-1.0.1-rc.1.tgz` or use a temporary npm prefix. Inspect `status`, run `models --details` and preview `configure <tool> --dry-run` before applying. Record the backup ID. Unconfigure removes managed tool fields. Disable managed MCP servers separately.

To undo a transaction, preview `gcat-helper backup restore <id> --dry-run` and rerun with `--yes` after inspecting affected paths. Restore in reverse order. Protect backups like keys. They can reinstate older credentials and overwrite later edits. To revert the npm CLI use `npm install -g @g-cat/coding-helper@1.0.0` only if necessary, taking account of that version's vulnerable dependency. Rollback does not change installed clients, plugins, shell variables or server keys.
