#!/usr/bin/env python3
"""A scripted stand-in for a coding CLI: real title, OSC 7501, focus reporting and a numbered menu.

agent_sim.py --title T --log FILE STEP...
STEP: working:SECONDS[:msg] | blocked:KIND:MSG:opt|opt|opt | done[:msg] | error:MSG | bell | idle
Logs every state it enters, every answer and every focus report with wall-clock times (JSON lines).
"""
import argparse, base64, json, os, re, select, sys, termios, time, tty

p = argparse.ArgumentParser(); p.add_argument("--title", default="sim"); p.add_argument("--log", required=True)
p.add_argument("--quiet-status", action="store_true", help="no OSC 7501, title only"); p.add_argument("steps", nargs="+")
a = p.parse_args()
fd = sys.stdin.fileno(); old = termios.tcgetattr(fd); tty.setraw(fd)

def log(**k):
    with open(a.log, "a") as f: f.write(json.dumps({"t": round(time.time(), 3), "title": a.title, **k}) + "\n")
def out(s): sys.stdout.write(s); sys.stdout.flush()
def title(s): out(f"\x1b]0;{s}\x07")
def report(state, msg="", kind=""):
    log(state=state, msg=msg)
    if a.quiet_status: return
    b = ":msg=" + base64.b64encode(msg.encode()).decode() if msg else ""
    out(f"\x1b]7501;state={state}:app=sim{':kind=' + kind if kind else ''}{b}\x1b\\")
def read(timeout):
    r, _, _ = select.select([fd], [], [], timeout)
    if not r: return ""
    d = os.read(fd, 4096).decode("utf8", "replace")
    for m in re.findall(r"\x1b\[[IO]", d): log(focus=m[-1] == "I")
    d = re.sub(r"\x1b\[[IO]", "", d)
    if d: log(input=d)
    if "\x03" in d: raise KeyboardInterrupt
    return d
def screen(*lines): out("\x1b[2J\x1b[H" + "\r\n".join(lines))

try:
    out("\x1b[?1049h\x1b[?1004h"); title(a.title)
    for step in a.steps:
        kind, _, rest = step.partition(":")
        if kind == "working":
            secs, _, msg = rest.partition(":"); report("working", msg); screen(a.title, "", "Working… " + msg)
            end = time.time() + float(secs); n = 0
            while time.time() < end: read(min(.2, max(0, end - time.time()))); n += 1; title("⠋⠙⠹⠸⠼⠴"[n % 6] + " " + a.title)
        elif kind == "blocked":
            k, msg, opts = rest.split(":"); opts = opts.split("|"); cur = 0
            report("blocked", msg, k); title("[ ! ] " + a.title); chosen = None
            while chosen is None:
                screen(a.title, "", msg, "", *[("❯ " if i == cur else "  ") + f"{i+1}. {o}" for i, o in enumerate(opts)])
                d = read(60)
                if d in ("\x1b[A", "\x1bOA"): cur = max(0, cur - 1)
                elif d in ("\x1b[B", "\x1bOB"): cur = min(len(opts) - 1, cur + 1)
                elif d == "\r": chosen = cur
                elif d.isdigit() and 0 < int(d) <= len(opts): chosen = int(d) - 1
            log(answer=opts[chosen]); title(a.title)
        elif kind == "bell": log(state="bell"); out("\x07")
        elif kind in ("done", "error", "idle"):
            report(kind, rest); title(a.title); screen(a.title, "", f"{kind}: {rest}", "", "> ")
            d = ""
            if step != a.steps[-1]:
                while "\r" not in d: d = read(60)
                log(answer="prompt")
    while True: read(60)
except KeyboardInterrupt: pass
finally:
    out("\x1b[?1004l\x1b[?1049l"); termios.tcsetattr(fd, termios.TCSADRAIN, old)
