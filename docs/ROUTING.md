# Gateway contract and migration

The canonical inference root is `https://api.gcat.ir/v1`. Manage credentials at [Panel](https://panel.gcat.ir). The existing `current` setting and fresh-install default remain on `https://ai.gcat.ir/v1` pending an authenticated cutover test and migration notice. Neither a plan name nor a model suffix describes an entitlement or price.

The optional `ir2` preset targets `https://ir2.api.gcat.ir/v1`. Treat its credentials and catalogue as independent. See [Panel #10](https://github.com/G-CAT-Devs/panel/issues/10) for the proposed shared gateway. An authenticated IR2 catalogue lookup succeeded on 2026-12-30. Inference, streaming, model equivalence and billing were not verified. Never replay a denied request on another host.

1. Inspect `gcat-helper status`. Choose a trusted endpoint. A custom `--base-url https://host/prefix/v1` survives plan changes. The helper strips a trailing `/v1` before constructing routes. Only loopback can use HTTP. Requests refuse redirects.
2. With a scoped test credential, `gcat-helper models --plan api --clear-base-url --details` checks the canonical host without saving changes. The key goes to that host. An absent context length is unknown. Use a returned public ID, including any public alias returned as an ID. The helper does not derive IDs from provider names or infer output limits from context length.
3. Review `gcat-helper auth --plan api --clear-base-url --dry-run` before running without `--dry-run`. This intentionally drops an override. Omit the clear flag to retain a private URL. An explicit `--plan ir2` stops if an existing custom URL would send the key to a different host. Reconfiguration validates the selected IDs and refreshes the managed clients. CLI preview alone skips discovery. Interactive auth guides replacement of unavailable selections before commit. Return with `auth --plan current` or restore the pre-change backup.
4. `doctor` reads the catalogue and inspects local config. A billable probe requires separate explicit consent in the dashboard or `doctor --probe --allow-billable --tool <id> --model <listed-id>`. A passing probe checks one request shape. Check the actual client separately for tools, login, extended sessions and streaming.

| Operation | Contract | Validation |
|---|---|---|
| Catalogue | GET /v1/models, Bearer | Nonempty data array with usable IDs. Disabled entries are ignored. |
| Claude Code | POST /v1/messages, Bearer and anthropic-version | Text content block |
| Codex | POST /v1/responses, Bearer, stream true | SSE with a successful response.completed, ID and a message with an output text block. Chat, JSON-only replies, premature EOF, failure and incomplete events fail. |
| OpenCode, Crush and Factory Droid | POST /v1/chat/completions, Bearer | Chat choice with message content |

Access errors stop setup. Check key validity for 401, permissions for 403 and credit requirements for 402. A provider-specific error can identify an unavailable model even on 401. Explicit quota errors are distinct from rate limiting. A bare 429 is ambiguous. No gateway text is forwarded. No automatic retry, alternative route, account change or payment action is performed by the helper. Vendor clients have their own behavior. Never include a real key in fixtures or screenshots.
