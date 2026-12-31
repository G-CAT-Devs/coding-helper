# Persian compatibility in 1.2.0

These captures show the CLI installed from a local npm tarball in isolated Windows profiles. Windows pseudoterminal output was replayed in VS Code's xterm.js renderer in headless Edge. The dashboard and model list use synthetic offline data. No repairs were applied.

The captures check layout and navigation. Font fallback and joining still need visual checks in native Windows Terminal, VS Code, macOS and Linux terminals.

## First launch and English recovery at 54 × 20

Press E or ث on the gateway screen to use English for the session. This does not save a language preference.

![Persian gateway](setup54.png)
![English recovery](english54.png)

## Diagnostics at 54 × 20

Press F on the gateway screen and choose the read-only check. Use Page Up and Page Down to read the report.

![Doctor menu](doctor54.png)
![Diagnostic results](repair54.png)

## Configured profile at 80 × 24

![Dashboard](dashboard80.png)
![Sample catalogue](models80.png)

## First launch at 120 × 40

![Wide gateway](setup120.png)
