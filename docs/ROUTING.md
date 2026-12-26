# G-CAT routing

The default plan `current` uses https://ai.gcat.ir for the panel and gateway. The alternate `api` plan uses https://api.gcat.ir and https://panel.gcat.ir. Keep the default until infrastructure confirms cutover and the protocol checks pass.

| Operation | Route |
|---|---|
| Catalogue | GET /v1/models |
| Claude Code | POST /v1/messages |
| Codex | POST /v1/responses |
| OpenCode, Crush and Factory Droid | POST /v1/chat/completions |

Use `auth --plan api --dry-run` before switching. The real command validates the catalogue and refreshes configured tools. `auth --plan current` switches back. Both clear a custom URL. For a trusted private gateway use `auth --base-url https://host/v1`. The helper removes a trailing /v1 before building routes. Redirects are rejected. HTTP is allowed for localhost development.

Catalogue success only confirms catalogue access. Run `doctor --probe --tool <id>` with a test key for each protocol. Probes use a short ping request and can incur charges. A 401 on inference after a successful listing needs a key entitlement or gateway synchronization check. A missing Responses route prevents current Codex operation.

Never put a production key into fixtures, issue reports or screenshots.
