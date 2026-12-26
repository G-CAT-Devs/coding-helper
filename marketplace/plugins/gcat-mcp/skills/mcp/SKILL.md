---
name: mcp
description: Set up and troubleshoot MCP servers
---

Start with `gcat-helper mcp list`. Check the executable and argument array for local servers or the HTTPS endpoint for remote ones. Explain that local servers can run code. Preview `gcat-helper mcp sync --tool <tool> --dry-run`. Confirm the source and permissions before enabling a server. Keep tokens out of commands.

Never request or print credentials, raw configuration files, backups or shell exports. Obtain permission before changes.
