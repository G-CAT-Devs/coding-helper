# Changelog

## 1.2.0 (2027-01-01)

- Start directly in Persian compatibility mode. Reset existing helper language and display preferences once, then respect saved choices. Use E for temporary English or `lang set en` to keep it.
- Translate interactive diagnostics and repair screens, keep ASCII recovery shortcuts, and support Persian keyboard equivalents. Manual calibration remains available.
- Add `lang render native|compat` and `lang reset`. Keep invocation overrides out of saved settings.

## 1.2.0-rc.2 (2026-12-31)

- Diagnose Persian display and typing before login. Review local Windows repairs and undo them using the repair ID.
- Bundle DejaVu Sans Mono 2.37 with its license. Offer the pinned OpenCode CLI when missing and restore missing owned renderer assets.
- Add guided recovery for remote terminals, macOS and Linux. Physical Windows visual review is pending.

## 1.2.0-rc.1 (2026-12-31)

- Enable Persian from the helper with one key, including before login. The bundled plugin targets OpenCode 2.7.0 and redraws the live editor and streamed conversation locally.
- Add `persian enable|disable|status|doctor opencode` and in-session `/gcat-rtl` diagnostics. Keep advanced legacy plugins available and migrate only unchanged managed entries.
- Exercise installation, rollback and interactive OpenCode against a local streaming fixture. Visual review remains open for terminal font spacing, selection and cross-platform behavior.

## 1.1.0 (2026-12-31)

- Default new interactive profiles to Persian with display calibration and English recovery. Support Persian-aware search, per-client reply guidance and optional OpenCode 2 RTL plugins.
- Browse saved catalogues by gateway and credential. Synchronize verified models into OpenCode, Claude Code, Crush, Droid and a dedicated Codex profile. Preserve custom entries and offer refresh on launch.
- New configurations require per-tool evidence for each selected model. This release includes no pre-approved IDs. Users can skip tools or explicitly authorize one potentially billable streaming tool-call test per model. Existing profiles remain available without migration.
- Skip and report tools with unverified or missing defaults during bulk model sync. A targeted refresh still stops when verification is missing.
- Stop billable checks when a saved custom gateway conflicts with the requested preset. Report rate limits, expired credentials and quota errors in JSON and streamed replies without printing gateway text.
- Check restored settings byte for byte before downgrading to v1.0.0, v1.0.2 or v1.0.3. Restore backups in reverse order before installing an older helper.

## 1.0.3 (2026-12-30)

- Add the optional IR2 gateway in setup, account settings and `--plan ir2`. Preserve existing defaults and custom endpoints.
- Validate the destination and key together. Replace unavailable primary, lightweight and per-tool choices before saving and refreshing managed clients in one transaction.
- Support read-only `models --key-stdin` and explicit model corrections with `--tool-model`, `--clear-override` and `--clear-small-model`. Add package upgrade checks from v1.0.2.

## 1.0.2 (2026-12-27)

- Run `gcat-helper configure opencode --save-in-opencode` to let OpenCode v1 and v2 read a private plaintext copy of the saved key when launched directly. The default remains environment or launcher. Rotation, removal and rollback include the key file.
- Use a private server for helper launches on detected OpenCode 2.6 and later 2.x versions so an existing service cannot reuse an old environment.

## 1.0.1 (2026-12-27)

- Identify the canonical API and preserve custom URLs until explicitly cleared. Retain the compatibility default during validation.
- Validate selected model IDs on setup, report known context lengths, and distinguish gateway denials, quota and rate limits. Remove offline setup after failed verification.
- Require explicit billable consent for CLI probes. Check for a completed Codex Responses stream and validate Messages and Chat replies separately. Live gateway compatibility remains unverified.
- Preserve settings inside existing providers, refuse conflicting credentials, and avoid running client binaries during detection. Separate install from update.
- Upgrade cross-spawn to 7.1.2 for Windows security fixes. Add isolated package upgrade and rollback checks, and restrict release publishing to matching stable tags.

## 1.0.0

- Released the five-client terminal manager, MCP registry, Claude marketplace, English and Persian UI, and configuration backups.
