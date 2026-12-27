---
name: doctor
description: Diagnose G-CAT connection and configuration errors
---

Use `gcat-helper doctor --json` for a read-only diagnosis. Distinguish missing tools from invalid keys, quota errors and network timeouts. For Codex check the Responses route. Explain that `doctor --probe --allow-billable --tool codex` makes a potentially billable request and ask before running it. For changed files review `gcat-helper backup list` and `backup restore <id> --dry-run` before restoring.

Never request or print credentials, raw configuration files, backups or shell exports. Obtain permission before changes.
