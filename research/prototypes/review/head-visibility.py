#!/usr/bin/env python3
# What does the HEAD view still show when a turn ends? Uses the real content of the commits named in the transcripts.
# python3 head-visibility.py <index.json> <repo with heads, pull heads and checkpoints>
import json, re, subprocess, sys, collections, statistics as st
index, repo = sys.argv[1:3]
src = open(__file__.replace("head-visibility", "session-rounds")).read(); ns = {}; sys.argv = ["x", index, repo, "/dev/null"]; exec(src[:src.index("rows = []")], ns)
human, cat, best = ns["human"], ns["cat"], ns["best"]
def git(*a): return subprocess.run(["git", "-C", repo, *a], capture_output=True, text=True, errors="replace")
cache = {}
def commit(short): # -> {path: changed lines} or None when the commit was never published
    if short not in cache:
        r = git("rev-parse", "-q", "--verify", short + "^{commit}")
        if r.returncode: cache[short] = None
        else:
            files = {}
            for l in git("show", "--first-parent", "-m", "--no-renames", "--numstat", "--format=", r.stdout.strip()).stdout.splitlines():
                p = l.split("\t")
                if len(p) == 3: files[p[2]] = (int(p[0]) + int(p[1])) if p[0] != "-" else 0
            cache[short] = files
    return cache[short]
SHA = re.compile(r"^\[(?:detached HEAD|[^\s\]]+)(?: \(root-commit\))? ([0-9a-f]{7,40})\] ", re.M); STAT = re.compile(r"(\d+) files? changed(?:, (\d+) insertions?\(\+\))?(?:, (\d+) deletions?\(-\))?")
RUN = re.compile(r"\bgit\b[^\n;|&]*\bcommit\b")
c = collections.Counter(); part = []; T = []
for sid, (size, sha) in best.items():
    turn = None; turns = []; calls = {}; root = None
    for line in cat(sha).decode("utf8", "replace").splitlines():
        try: d = json.loads(line)
        except Exception: continue
        if "message" not in d or d.get("isSidechain"): continue
        if human(d): turn = dict(sid=sid, edits=[], commits=[], unresolved=0, ran=0); turns.append(turn)
        if turn is None: continue
        root = root or d.get("cwd"); body = d["message"].get("content")
        if isinstance(body, list):
            for q in body:
                if q.get("type") == "tool_use" and q.get("name") == "Bash": calls[q["id"]] = str(q.get("input", {}).get("command", ""))
                if q.get("type") == "tool_result" and RUN.search(calls.get(q.get("tool_use_id"), "")):
                    turn["ran"] += 1; text = q.get("content"); text = "\n".join(b.get("text", "") for b in text if isinstance(b, dict)) if isinstance(text, list) else str(text or ""); found = SHA.findall(text)
                    for s in found: turn["commits"].append((len(turn["edits"]), commit(s)))
                    if not found: turn["unresolved"] += 1
        r = d.get("toolUseResult")
        if isinstance(r, dict) and r.get("filePath") and r.get("structuredPatch") is not None:
            n = sum(1 for h in r["structuredPatch"] for l in h["lines"] if l[:1] in "+-") or (len(str(r.get("content", "")).splitlines()) if r.get("type") == "create" else 0); turn["edits"].append((r["filePath"], n))
    T += [t for t in turns if t["edits"]]
def tail(path, files): return next((f for f in files if path.endswith("/" + f)), None)
for t in T:
    c["edit turns"] += 1; last = {}; lines = collections.Counter()
    for i, (p, n) in enumerate(t["edits"]): last[p] = i; lines[p] += n
    if not t["ran"]: c["no commit command"] += 1; continue
    c["ran git commit"] += 1; known = [(at, f) for at, f in t["commits"] if f is not None]
    if not t["commits"]: c["no commit line in the output"] += 1; continue
    if len(known) < len(t["commits"]): c["commit not in the public repository"] += 1; continue
    c["content of every commit known"] += 1; gone = {p for p in last if any(at > last[p] and tail(p, f) for at, f in known)}
    inrepo = {p for p in last if "/.claude/" not in p and not p.startswith(("/tmp/", "/private/tmp/"))}
    if not inrepo: c["edited only files outside the repository"] += 1; continue
    share = sum(lines[p] for p in gone & inrepo) / max(1, sum(lines[p] for p in inrepo)); part.append(share)
    c["every edited file invisible in HEAD view" if inrepo <= gone else "some edited files invisible" if gone & inrepo else "all edited files still visible"] += 1
print(json.dumps(c, indent=1)); print("share of the turn's edited lines gone from the HEAD view, turns with known commits: mean", round(st.mean(part), 3), "n", len(part), ">=99%:", sum(x > .99 for x in part))
