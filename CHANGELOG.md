# Changelog

## Unreleased

- Let OpenCode v1 and v2 use a private key file for direct launches after explicit consent. Include rotation, removal and rollback in the existing configuration transaction. Use a private server for helper launches on detected OpenCode 2.6+ in the 2.x series.

## 1.0.1 (2026-12-27)

- Identify the canonical API and preserve custom URLs until explicitly cleared. Retain the compatibility default during validation.
- Validate selected model IDs on setup, report known context lengths, and distinguish gateway denials, quota and rate limits. Remove offline setup after failed verification.
- Require explicit billable consent for CLI probes. Check for a completed Codex Responses stream and validate Messages and Chat replies separately. Live gateway compatibility remains unverified.
- Preserve settings inside existing providers, refuse conflicting credentials, and avoid running client binaries during detection. Separate install from update.
- Upgrade cross-spawn to 7.1.2 for Windows security fixes. Add isolated package upgrade and rollback checks, and restrict release publishing to matching stable tags.

## 1.0.0

- Released the five-client terminal manager, MCP registry, Claude marketplace, English and Persian UI, and configuration backups.
