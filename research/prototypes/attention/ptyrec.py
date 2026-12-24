#!/usr/bin/env python3
"""Record a TUI inside Kiteline's own private tmux (same preset) with a timestamped event log.

Session(name, argv, cwd, env, tmux=True) -> .key/.text/.wait_* ; writes <out>/<name>.jsonl:
  {"t":sec,"k":"o","d":<raw output>}  {"t","k":"i","d":<input>}  {"t","k":"p",...process sample}
  {"t","k":"g","s":<ground-truth state>,"why":...}  {"t","k":"m", ...note}
"""
import json, os, re, shlex, subprocess, threading, time, codecs, signal

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../.."))
TMUX = os.path.join(ROOT, "dist/native/bin/tmux")
TERMINFO = os.path.join(ROOT, "dist/native/share/terminfo")
CLK = os.sysconf("SC_CLK_TCK")

PRESET = """set -g status off
set -g window-size latest
set -g default-terminal tmux-256color
set -g history-limit 10000
set -g default-size {cols}x{rows}
set -g remain-on-exit on
set -g mouse on
set -g allow-passthrough off
set -g program-status {ps}
set -g set-clipboard external
set -g focus-events {fe}
"""

def unesc(b: bytes) -> bytes:
    return re.sub(rb"\\([0-7]{3})", lambda m: bytes([int(m.group(1), 8)]), b)

def proc_table():
    t = {}
    for p in os.listdir("/proc"):
        if not p.isdigit():
            continue
        try:
            s = open(f"/proc/{p}/stat").read()
        except OSError:
            continue
        comm = s[s.index("(") + 1 : s.rindex(")")]
        f = s[s.rindex(")") + 2 :].split()
        t[int(p)] = dict(comm=comm, st=f[0], ppid=int(f[1]), pgrp=int(f[2]), tpgid=int(f[5]),
                         cpu=int(f[11]) + int(f[12]), ccpu=int(f[13]) + int(f[14]))
    return t

class Session:
    def __init__(self, name, argv, cwd, env, out, cols=120, rows=36, program_status="on", sample=0.25, focus_events="off"):
        self.name = name
        self.dir = f"/tmp/kla-{os.getpid()}-{name}"[:80]
        os.makedirs(self.dir, exist_ok=True)
        self.sock = self.dir + "/s"
        self.log = open(os.path.join(out, name + ".jsonl"), "w")
        self.lock = threading.Lock()
        self.t0 = time.time()
        self.buf = bytearray()
        self.last_out = 0.0
        conf = self.dir + "/conf"
        open(conf, "w").write(PRESET.format(cols=cols, rows=rows, ps=program_status, fe=focus_events))
        env = dict(env, TERMINFO_DIRS=TERMINFO + ":/usr/share/terminfo:")
        env.pop("TMUX", None)
        self.env = env
        subprocess.run([TMUX, "-S", self.sock, "-f", conf, "new-session", "-d", "-x", str(cols), "-y", str(rows),
                        "-c", cwd, "sleep 0.7; exec " + shlex.join(argv)], env=env, check=True)
        self.pane_pid = int(self.tm("display-message", "-p", "#{pane_pid}"))
        self.ctl = subprocess.Popen([TMUX, "-S", self.sock, "-C", "attach", "-f", "no-output" if False else "ignore-size"],
                                    env=env, stdin=subprocess.PIPE, stdout=subprocess.PIPE)
        self.note(meta=dict(argv=argv, cols=cols, rows=rows, t0=self.t0, ps=program_status))
        self.alive = True
        threading.Thread(target=self._read, daemon=True).start()
        threading.Thread(target=self._sample, args=(sample,), daemon=True).start()

    def tm(self, *a):
        return subprocess.run([TMUX, "-S", self.sock, *a], env=self.env, capture_output=True, text=True).stdout.strip()

    def now(self):
        return round(time.time() - self.t0, 4)

    def ev(self, **k):
        with self.lock:
            if not self.log.closed:
                self.log.write(json.dumps(dict(t=self.now(), **k)) + "\n")
                self.log.flush()

    def note(self, **k):
        self.ev(k="m", **k)

    def truth(self, s, why=""):
        self.ev(k="g", s=s, why=why)

    def _read(self):
        dec = codecs.getincrementaldecoder("utf-8")("replace")
        for line in self.ctl.stdout:
            line = line.rstrip(b"\r\n")
            if line.startswith(b"%output "):
                raw = unesc(line.split(b" ", 2)[2])
                self.buf += raw
                self.last_out = time.time()
                self.ev(k="o", d=dec.decode(raw))
            elif line.startswith(b"%exit"):
                break
        self.alive = False

    def _sample(self, dt):
        while self.alive:
            t = proc_table()
            root = t.get(self.pane_pid)
            if not root:
                break
            kids = {}
            for p, v in t.items():
                kids.setdefault(v["ppid"], []).append(p)
            stack, tree = [self.pane_pid], []
            while stack:
                p = stack.pop()
                tree.append(p)
                stack += kids.get(p, [])
            self.ev(k="p", fg=root["tpgid"], pg=root["pgrp"], n=len(tree),
                    cpu=sum(t[p]["cpu"] + t[p]["ccpu"] for p in tree), own=root["cpu"],
                    kids=[t[p]["comm"] for p in tree[1:]][:12])
            time.sleep(dt)

    def screen(self):
        return self.tm("capture-pane", "-p")

    def key(self, *names):
        for n in names:
            self.ev(k="i", d=f"<{n}>")
            self.tm("send-keys", n)
            time.sleep(0.15)

    def text(self, s):
        self.ev(k="i", d=s)
        self.tm("send-keys", "-l", s)
        time.sleep(0.3)

    def raw(self, b):
        self.ev(k="i", d="RAW " + repr(b))
        self.tm("send-keys", "-H", *[f"{x:02x}" for x in b])

    def wait(self, pat, timeout=60, poll=0.15):
        end = time.time() + timeout
        while time.time() < end:
            s = self.screen()
            if re.search(pat, s):
                return s
            time.sleep(poll)
        self.note(timeout=pat)
        return None

    def wait_quiet(self, q=1.5, timeout=60):
        end = time.time() + timeout
        while time.time() < end:
            if self.last_out and time.time() - self.last_out > q:
                return True
            time.sleep(0.1)
        return False

    def close(self):
        self.tm("kill-server")
        self.alive = False
        time.sleep(0.2)
        try:
            self.ctl.wait(2)
        except Exception:
            self.ctl.kill()
        with self.lock:
            self.log.close()

OSC = re.compile(rb"\x1b\](.*?)(?:\x07|\x1b\\)", re.S)

def summarize(path):
    """List non-rendering signals (OSC/BEL/DCS) with times."""
    evs = [json.loads(l) for l in open(path)]
    out, acc = [], ""
    for e in evs:
        if e["k"] == "o":
            acc = (acc + e["d"])[-200000:]
            pos = 0
            for m in re.finditer(r"\x1b\](.*?)(\x07|\x1b\\)|\x1bP(.*?)\x1b\\|\x07", acc, re.S):
                pos = m.end()
                if m.group(1) is not None:
                    code = m.group(1).split(";", 1)[0]
                    if code in ("8", "11", "10", "4", "104", "110", "111", "112"):
                        continue
                    out.append((e["t"], "OSC " + m.group(1)[:200]))
                elif m.group(3) is not None:
                    out.append((e["t"], "DCS " + m.group(3)[:160].replace("\x1b", "ESC")))
                else:
                    out.append((e["t"], "BEL"))
            # keep an unterminated tail
            tail = acc[pos:]
            i = max(tail.rfind("\x1b]"), tail.rfind("\x1bP"))
            acc = tail[i:] if i >= 0 else tail[-1:] if tail.endswith("\x1b") else ""
        elif e["k"] in "ig":
            out.append((e["t"], ("INPUT " + e["d"]) if e["k"] == "i" else f"== TRUTH {e['s']} {e.get('why','')}"))
        elif e["k"] == "m":
            out.append((e["t"], "NOTE " + json.dumps({k: v for k, v in e.items() if k not in "tk"})[:200]))
    return out

if __name__ == "__main__":
    import sys
    last = None
    rep = 0
    for t, s in summarize(sys.argv[1]):
        norm = re.sub(r"[\u2800-\u28ff✳✶✻✽✢·]", "*", s)
        if norm == last:
            rep += 1
            continue
        if rep:
            print(f"          ... repeated {rep}x")
        rep = 0
        last = norm
        print(f"{t:9.2f} {s!r}")
