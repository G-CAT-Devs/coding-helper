# Persian rendering review for OpenCode 2.7.0

## Windows recordings

Both terminals ran the actual OpenCode CLI with isolated profiles. A loopback provider streamed fixed sample text. The baseline had no RTL plugin. The second run used the plugin installed by the helper. The VS Code development host launched the same fixture in an isolated integrated terminal. The production feature needs no VS Code extension.

| Terminal | Original | G-CAT Persian |
| --- | --- | --- |
| Windows Terminal 1.25.3551.0 | [Frame](wt-before.png) · [Recording](wt-before.mp4) | [Frame](wt-after.png) · [Recording](wt-after.mp4) |
| VS Code 1.118.1 on Windows | [Frame](vs-before.png) · [Recording](vs-before.mp4) | [Frame](vs-after.png) · [Recording](vs-after.mp4) |

![OpenCode with the Persian display enabled in Windows Terminal](wt-after.png)

The prompt was «سلام، فایل src/main.ts را بررسی کن». The original text reached the fixture. Check the path, command, list marker and unchanged JavaScript block in each recording. The Windows Terminal font leaves gaps between some contextual letter forms. The renderer cannot choose the user's terminal font.

## Reproduce without a gateway key

1. Run `npm ci` and `npm run build`. Use an npm installation of `@opencode/cli@2.7.0` on PATH, Python 3.10 or later and, on Windows, pywinpty.
2. Run `python3 scripts/rtl-pty.py "$(command -v opencode)"` on Linux or macOS. In PowerShell run `python scripts/rtl-pty.py "$(npm root -g)\@opencode\cli\bin\opencode.exe"`.
3. The test runs a temporary home and server, sends arrow keys, inserts and deletes a letter, pastes mixed text, resizes from 120×40 through 80×24 and 54×20, verifies the submitted Unicode and checks for shaped reply output. It requires no credentials. CI uses the Linux and macOS npm binaries.
4. In a separate test profile check the helper's P shortcut, ordinary `opencode`, the configured helper launcher and the in-session commands. Check that English-only prompts, slash completion, permission dialogs, tool output and shell mode retain their normal behavior.
5. Before a stable release, have an Iranian Persian reader verify typing, spacing, long paragraphs, mixed lists and editing in both Windows applications. Check Shift selection, mouse selection, copying from OpenCode, multiline undo and shortcuts. Check macOS Terminal, iTerm2 and a graphical Linux terminal separately. PTY assertions cannot verify the displayed font or the system clipboard.

## Design and recovery

OpenCode 2.7.0 supplies [the plugin context](https://github.com/anomalyco/opencode/blob/v2.7.0/packages/plugin/src/tui/context.ts) and [OpenTUI's frame callback](https://github.com/anomalyco/opentui/blob/v0.9.18/packages/core/src/renderer.ts). The renderer depends on version-specific text node identities and coordinate conventions. It runs in the terminal process. It does not hook provider traffic, persist conversations, run shell commands or log prompts. The empty server entry allows discovery of the local TUI plugin on Windows.

The helper stores three plugin files under its private directory, a personal instruction file, and references to both in OpenCode settings. The package includes its own copy of the bidi-js code and license. Setup saves one transaction. Use `gcat-helper backup list`, then `gcat-helper backup restore <id> --dry-run` and restore with `--yes` after review. Restore newer transactions first. Disable or restore before downgrading the helper. A separate npm upgrade needs its own rollback.

The display hook reshapes visible text only. Native terminal screen selection can expose presentation forms. Use OpenCode's copy command for the original message. An unrecognized renderer pauses and exposes recovery instructions. On version drift, run `gcat-helper persian doctor opencode` and leave the host unchanged until the new version passes the PTY and visual checks. A custom directory or remote plugin name may hide another RTL plugin from conflict detection. Review `/plugins` if two renderers appear active.

## Follow-up work after visual sign-off

Open separate compatibility work for each client, in the following order. Reuse the mixed-text fixture and require an ordinary launch, correct visual editing, unchanged wire text, local rendering and reversible setup in each client. Keep only the existing Persian reply preference for a client whose display integration has not passed.

1. **Claude Code** — test the public terminal extension surface for editor and output rendering alongside the personal language rule. Preserve slash completion and permission prompts.
2. **Codex CLI** — reproduce [the upstream Persian input issue](https://github.com/openai/codex/issues/66123) in the G-CAT profile. Check the Rust TUI and keep the default profile intact.
3. **Crush** — evaluate [the upstream BiDi request](https://github.com/charmbracelet/crush/issues/2311) and the Go terminal renderer with Ctrl+L and mixed-language Markdown.
4. **Factory Droid** — check terminal support with a signed-in fixture account. Verify the renderer separately from [lifecycle hooks](https://docs.factory.com/harness/hooks). Keep authentication and shell permission surfaces unchanged.

Where the client lacks an appropriate hook, prepare an upstream reproduction and request a rendering interface. Do not install binary patches or shell aliases.
