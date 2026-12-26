# Routing: how the helper reaches G-CAT

Source of truth: `G-CAT-Devs/infra` (routing architecture, documented there)
and the public architecture page at docs.gcat.ir (v3.1 target).

## Today

```
coding tool ──HTTPS──▶ ai.gcat.ir ──▶ panel + OmniRoute engine (:20128)
                          │
                          ├─ /v1/chat/completions   OpenAI-compatible
                          ├─ /v1/models             live model catalogue
                          └─ /v1/messages           Anthropic-compatible (Claude Code)
```

- One API key (`Authorization: Bearer $GCAT_KEY`) for Claude, GPT, Gemini,
  DeepSeek and more — change the model name, keep your code.
- Helper plan name: **`current`** (the default).
  - OpenAI base: `https://ai.gcat.ir/v1`
  - Anthropic base: `https://ai.gcat.ir`

## Target (architecture v3.1)

```
coding tool ──HTTPS──▶ api.gcat.ir ──▶ OmniRoute engine (:20128)   [pure /v1/*]
browser     ──HTTPS──▶ panel.gcat.ir ─▶ panel + shop (:3000)
ai.gcat.ir  ──301────▶ panel.gcat.ir / api.gcat.ir (legacy clients)
```

- Helper plan name: **`api`**.
  - OpenAI base: `https://api.gcat.ir/v1`
  - Anthropic base: `https://api.gcat.ir`
  - Panel: `https://panel.gcat.ir`

## Cutover runbook (helper side)

1. DNS + nginx for `api.gcat.ir` / `panel.gcat.ir` live (infra repo).
2. Announce: users run one command — no reinstall, configs are rewritten
   in place with backups:

   ```bash
   npx @g-cat/coding-helper auth --plan api
   gcat-helper doctor   # endpoint check must go green
   ```

3. Keep the `ai.gcat.ir` alias/redirect alive for legacy clients until
   usage drops to zero, then flip the helper default plan in a patch release.

## Overrides

- `--base-url https://host` on `auth` for staging/self-hosted OmniRoute.
- `GCAT_API_KEY` env var beats the stored key and is never persisted.
- Codex `wire_api`: defaults to `chat`; if the deployment exposes
  `/v1/responses`, reconfigure with `--wire-api responses`.
