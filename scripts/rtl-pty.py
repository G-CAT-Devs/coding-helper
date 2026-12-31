"""Run the built helper and a real OpenCode 2.7.0 against loopback only.

Requires Python 3.10+ and, on Windows, pywinpty. Run after npm run build.
Supply the native OpenCode executable, e.g. python scripts/rtl-pty.py /path/to/opencode.
"""
import json
import os
import shutil
import subprocess
import sys
import tempfile
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

MODEL = "local-test"
PROMPT = "سلام دنیا فایل src/main.ts را می‌خواهم"
received = []
ready = threading.Event()


class Fixture(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers["content-length"])))
        assert self.path == "/v1/chat/completions"
        assert self.headers["Authorization"] == "Bearer local-fixture"
        assert body["model"] == MODEL
        received.append(body["messages"][-1]["content"])
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream" if body.get("stream") else "application/json")
        self.end_headers()
        data = dict(id="chatcmpl-local", created=1710000000, model=MODEL, object="chat.completion")
        if not body.get("stream"):
            data["choices"] = [dict(index=0, message=dict(role="assistant", content="OK"), finish_reason="stop")]
            self.wfile.write(json.dumps(data).encode())
            return
        data["object"] += ".chunk"
        for part in ["پاس", "خ فارسی ", "با فایل ", "\x60src/main.ts\x60", "\n\n- دستور npm test را اجرا کن.",
                     "\n\n\x60\x60\x60js\nconsole.log('سلام')\n\x60\x60\x60", "\n\nتوضیح پایانی", ""]:
            choice = dict(index=0, delta=dict(content=part) if part else {},
                          finish_reason=None if part else "stop")
            self.wfile.write(("data: " + json.dumps(dict(data, choices=[choice])) + "\n\n").encode())
            self.wfile.flush()
            time.sleep(.12)
        self.wfile.write(b"data: [DONE]\n\n")
        ready.set()


def terminal(cmd, cwd, env):
    if os.name == "nt":
        import winpty
        p = winpty.PtyProcess.spawn(cmd, cwd=str(cwd), env=env, dimensions=(40, 120))
        return p.read, p.write, p.setwinsize, lambda: p.terminate(force=True)
    import pty
    import fcntl
    import struct
    import termios
    import signal
    import codecs
    master, slave = pty.openpty()

    def resize(h, w):
        fcntl.ioctl(master, termios.TIOCSWINSZ, struct.pack("HHHH", h, w, 0, 0))

    resize(40, 120)
    p = subprocess.Popen(cmd, cwd=cwd, env=env, stdin=slave, stdout=slave, stderr=slave,
                         start_new_session=True)
    os.close(slave)
    decode = codecs.getincrementaldecoder("utf-8")("replace")

    def change(h, w):
        resize(h, w)
        p.send_signal(signal.SIGWINCH)

    def stop():
        p.terminate()
        try:
            p.wait(timeout=3)
        except subprocess.TimeoutExpired:
            p.kill()
            p.wait()
        os.close(master)
    return lambda n: decode.decode(os.read(master, n)), lambda s: os.write(master, s.encode()), change, stop


def check(home, server):
    root = Path(__file__).resolve().parents[1]
    binary = Path(sys.argv[1]).absolute()
    project = home / "project"
    project.mkdir()
    env = {k: v for k, v in os.environ.items() if k.upper() in {
        "SYSTEMROOT", "WINDIR", "COMSPEC", "PATHEXT", "PATH", "OS", "TEMP", "TMP", "LANG"
    }}
    for key, folder in dict(HOME="", USERPROFILE="", XDG_CONFIG_HOME=".config", XDG_DATA_HOME="data",
                            XDG_STATE_HOME="state", XDG_CACHE_HOME="cache", APPDATA="roam",
                            LOCALAPPDATA="local", GCAT_HELPER_HOME="helper").items():
        env[key] = str(home / folder)
        (home / folder).mkdir(exist_ok=True)
    env.update(TERM="xterm-256color", GCAT_API_KEY="local-fixture", DISABLE_TELEMETRY="1",
               DO_NOT_TRACK="1", OPENCODE_DISABLE_AUTOUPDATE="1", OPENCODE_DISABLE_MODELS_FETCH="1",
               NO_PROXY="localhost,127.0.0.1", HTTPS_PROXY="http://127.0.0.1:1", HTTP_PROXY="http://127.0.0.1:1")
    config = home / ".config/opencode/opencode.json"
    config.parent.mkdir()
    provider = dict(name="G-CAT", package="@opencode/ai/providers/openai-compatible", env=["GCAT_API_KEY"],
                    settings=dict(baseURL=f"http://127.0.0.1:{server.server_port}/v1"), models={MODEL: dict(name=MODEL)})
    config.write_text(json.dumps(dict(providers=dict(gcat=provider), model="gcat/" + MODEL)), encoding="utf8")
    helper = [shutil.which("node"), str(root / "bin/gcat-helper.mjs")]
    subprocess.run(helper + ["persian", "enable", "opencode", "--yes"], env=env, cwd=project, check=True)
    read, write, resize, close = terminal([str(binary), "--standalone"], project, env)
    frames = []

    def capture():
        try:
            while True:
                chunk = read(8192)
                if not chunk:
                    return
                frames.append(chunk)
                if "\x1b[6n" in chunk:
                    write("\x1b[1;1R")
                if "\x1b[c" in chunk:
                    write("\x1b[?1;2c")
        except (EOFError, OSError):
            pass

    threading.Thread(target=capture, daemon=True).start()
    try:
        limit = time.monotonic() + 35
        while "G-CAT" not in "".join(frames):
            if time.monotonic() > limit:
                raise RuntimeError("Local model did not appear in the TUI")
            time.sleep(.2)
        time.sleep(1)
        for char in "سلام دنیا":
            write(char)
            time.sleep(.12)
        time.sleep(.5)
        assert "ﺳ" in "".join(frames), "Persian initial seen form missing in composer"
        for edit in ["\x1b[C", "ژ", "\x7f", "\x1b[D"]:
            write(edit)
            time.sleep(.25)
        write("\x1b[200~" + PROMPT[len("سلام دنیا"):] + "\x1b[201~")
        time.sleep(.6)
        for rows, cols in [(24, 80), (20, 54), (40, 120)]:
            resize(rows, cols)
            time.sleep(.6)
        offset = len(frames)
        write("\r")
        assert ready.wait(30), "No streamed local response"
        time.sleep(2)
        assert PROMPT in received, "Editor changed the submitted Unicode"
        answer = "".join(frames[offset:])
        assert "ﭘ" in answer and "ﺗ" in answer, "Missing shaped reply"
        assert "Persian paused" not in "".join(frames)
        print("OpenCode PTY passed: Persian editing, bracketed paste, resize and streamed text")
    finally:
        close()


if __name__ == "__main__":
    with tempfile.TemporaryDirectory(prefix="gcat-rtl-", ignore_cleanup_errors=True) as folder:
        with ThreadingHTTPServer(("127.0.0.1", 0), Fixture) as server:
            threading.Thread(target=server.serve_forever, daemon=True).start()
            try:
                check(Path(folder).resolve(), server)
            finally:
                server.shutdown()
