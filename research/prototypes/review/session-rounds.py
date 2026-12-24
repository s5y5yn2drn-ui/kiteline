#!/usr/bin/env python3
# Replays published Claude Code transcripts turn by turn (aggregate statistics only).
# Each line of each touched file carries a tag: original, or the human turn that inserted it.
import json, subprocess, sys, re, collections, statistics as st
index, repo, out = sys.argv[1:4]
dirs = json.load(open(index))
def cat(sha): return subprocess.run(["git", "-C", repo, "cat-file", "-p", sha], capture_output=True).stdout
best = {}
for ref, d, files in dirs:
    # Two layouts exist: full.jsonl next to metadata.json, and raw_transcript in its own tree.
    name = next((n for n in ("full.jsonl", "raw_transcript") if n in files), None)
    if not name or files[name][0] > 40_000_000: continue
    p = subprocess.Popen(["git", "-C", repo, "cat-file", "-p", files[name][1]], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
    head = p.stdout.read(20000).decode("utf8", "replace"); p.kill(); p.wait(); p.stdout.close()
    m = re.search(r'"sessionId":"([0-9a-f-]{36})"', head)
    if not m or '"session_meta"' in head: continue
    sid = m[1]
    if sid not in best or files[name][0] > best[sid][0]: best[sid] = (files[name][0], files[name][1])
print("claude sessions", len(best), file=sys.stderr)

SKIP = ("<command-", "<local-command", "Caveat:", "[Request interrupted", "<task-notification", "<bash-", "<system-reminder", "This session is being continued", "<teammate-message", "Stop hook feedback")
def human(d):
    if d.get("type") != "user" or d.get("isMeta") or d.get("isSidechain") or d.get("toolUseResult") is not None or d.get("isCompactSummary"): return None
    origin = d.get("origin")
    if isinstance(origin, dict) and origin.get("kind") not in (None, "human"): return None
    c = d["message"].get("content")
    if isinstance(c, list):
        if any(b.get("type") == "tool_result" for b in c): return None
        c = "\n".join(b.get("text", "") for b in c if b.get("type") == "text")
    if not c or not c.strip() or c.lstrip().startswith(SKIP): return None
    return c.strip()

class File:
    def __init__(self): self.lines = None; self.deleted = collections.Counter(); self.size = 0
    def grow(self, n):
        if self.lines is None: self.lines = []
        while len(self.lines) < n: self.lines.append(("o", len(self.lines)))
def apply(f, hunks, turn, stats):
    shift = 0
    for h in hunks:
        at = max(0, h["oldStart"] - 1 + shift); f.grow(at + h["oldLines"])
        for l in h["lines"]:
            if l[:1] == "+": f.lines.insert(at, ("i", turn)); at += 1; shift += 1
            elif l[:1] == "-":
                f.grow(at + 1); tag = f.lines.pop(at); shift -= 1
                if tag[0] == "o": f.deleted[turn] += 1
                elif tag[1] != turn: stats["del_prior"] += 1
            elif l[:1] == "\\": pass
            else: at += 1

rows = []
for sid, (size, sha) in best.items():
    turn, files, hist, stats = 0, {}, [], collections.Counter()
    committed_at = None; prompts = []; base = 0
    def close():
        if not turn: return
        cum = sum(sum(1 for t in f.lines or [] if t[0] == "i") + sum(f.deleted.values()) for f in files.values())
        new = sum(sum(1 for t in f.lines or [] if t == ("i", turn)) + f.deleted[turn] for f in files.values()) + stats["del_prior"]
        hist.append(dict(turn=turn, cum=cum, new=new, edited=stats["edits"], commits=stats["commits"], edits_after_commit=stats["after"], adds=stats["addall"], bashwrite=stats["bashwrite"], prompt=len(prompts[-1])))
    calls = {}
    for line in cat(sha).decode("utf8", "replace").splitlines():
        try: d = json.loads(line)
        except Exception: continue
        if "message" not in d: continue
        p = human(d)
        if p:
            close(); stats = collections.Counter(); turn += 1; prompts.append(p); continue
        if not turn: continue
        c = d["message"].get("content")
        if d.get("type") == "assistant" and isinstance(c, list):
            for b in c:
                if b.get("type") == "tool_use" and b.get("name") == "Bash":
                    cmd = str(b.get("input", {}).get("command", ""))
                    if re.search(r"\bgit\b[^\n;|&]*\bcommit\b", cmd): stats["commits"] += 1; stats["after"] = 0
                    if re.search(r"\bgit\b[^\n;|&]*\badd\b", cmd): stats["addall"] += 1
                    if re.search(r"(gofmt|goimports|golangci-lint[^\n]*--fix|mise run fmt|sed -i|prettier|perl -i|>\s*[\w./-]+\.(go|md|ts|py|json|yml))", cmd): stats["bashwrite"] += 1
        r = d.get("toolUseResult")
        if isinstance(r, dict) and r.get("filePath") and (r.get("structuredPatch") is not None):
            f = files.setdefault(r["filePath"], File())
            if r.get("type") == "create" and r.get("content"):
                f.lines = [("i", turn)] * len(str(r["content"]).splitlines())
            else: apply(f, r["structuredPatch"], turn, stats)
            stats["edits"] += 1; stats["after"] += 1
    close()
    if hist: rows.append(dict(id=sid[:8], turns=hist))
json.dump(rows, open(out, "w"))

T = [t for r in rows for t in r["turns"]]
E = [t for t in T if t["edited"]]
print("sessions", len(rows), "human turns", len(T), "turns with file edits", len(E))
print("turns/session median", st.median(len(r["turns"]) for r in rows), "edit-turns/session median", st.median(sum(1 for t in r["turns"] if t["edited"]) for r in rows))
multi = [[t for t in r["turns"] if t["edited"]] for r in rows]; multi = [m for m in multi if len(m) >= 2]
print("sessions with >=2 edit turns", len(multi))
by = collections.defaultdict(list)
for m in multi:
    for k, t in enumerate(m, 1): by[min(k, 8)].append((t["cum"], t["new"]))
for k in sorted(by):
    c = [a for a, _ in by[k]]; n = [b for _, b in by[k]]
    print(f"edit-round {k}{'+' if k==8 else ''}: n={len(c)} cum median={st.median(c):.0f} new median={st.median(n):.0f} pooled new/cum={sum(n)/max(1,sum(c)):.2f} median ratio={st.median(b/max(1,a) for a,b in by[k]):.2f}")
tot_c = sum(t["cum"] for m in multi for t in m[1:]); tot_n = sum(t["new"] for m in multi for t in m[1:])
print("rounds>=2: reading cumulative", tot_c, "reading new only", tot_n, f"ratio {tot_n/max(1,tot_c):.3f}")
com = [t for t in E if t["commits"]]
print(f"edit turns with a commit inside the turn: {len(com)}/{len(E)} = {len(com)/len(E):.2%}; of those nothing edited afterwards: {sum(1 for t in com if not t['edits_after_commit'])/max(1,len(com)):.2%}")
print(f"edit turns that also wrote files through Bash (formatter, sed, redirect): {sum(1 for t in E if t['bashwrite'])/len(E):.2%}")
print(f"turns without any edit: {(len(T)-len(E))/len(T):.2%}; prompt chars median {st.median(t['prompt'] for t in T)}")
