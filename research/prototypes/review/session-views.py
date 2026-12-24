#!/usr/bin/env python3
# Fair comparison: what the views Kiteline has today show at the end of each edit turn, versus "since my last message".
#   HEAD view   = uncommitted lines (resets on commit; a commit inside the turn hides that turn's work)
#   branch view = everything on the branch since the session started (resets on branch change)
# Approximation: a commit is assumed to take everything; edits are those of Edit/Write in the main transcript.
import importlib.util, json, subprocess, sys, re, collections, statistics as st, random
index, repo, prompts_out = sys.argv[1:4]
src = open(__file__.replace("session-views", "session-rounds")).read()
ns = {}; sys.argv = ["x", index, repo, "/dev/null"]
exec(src[:src.index("rows = []")], ns)
human, File, cat, best = ns["human"], ns["File"], ns["cat"], ns["best"]

class Doc:
    """line tags: (turn, committed) for inserts, None for original; deletions as Counter[(turn, committed)]"""
    def __init__(self): self.l = []; self.d = collections.Counter()
    def grow(self, n):
        while len(self.l) < n: self.l.append(None)
def apply(f, hunks, turn, x):
    shift = 0
    for h in hunks:
        at = max(0, h["oldStart"] - 1 + shift); f.grow(at + h["oldLines"])
        for l in h["lines"]:
            if l[:1] == "+": f.l.insert(at, (turn, False)); at += 1; shift += 1
            elif l[:1] == "-":
                f.grow(at + 1); tag = f.l.pop(at); shift -= 1
                # Removing an uncommitted line leaves no trace versus HEAD; removing anything older does.
                if tag is None or tag[1]: f.d[(turn, False)] += 1
                if tag is not None and tag[0] != turn: x["del_prior"] += 1
            elif l[:1] != "\\": at += 1
turns, samples = [], []
for sid, (size, sha) in best.items():
    turn = 0; files = {}; x = collections.Counter(); branch = None; k = 0; pending = None
    def close():
        global turns
        if not turn or not x["edits"]: return False
        head = headnew = br = brnew = new = 0
        for f in files.values():
            for t in f.l:
                if t is None: continue
                br += 1; n = t[0] == turn; brnew += n
                if not t[1]: head += 1; headnew += n
            for t, c in f.d.items():
                br += c; n = t[0] == turn; brnew += c * n
                if not t[1]: head += c; headnew += c * n
        new = brnew + x["del_prior"]
        turns.append(dict(s=sid, k=k + 1, head=head, headnew=headnew, br=br, new=new, commit=x["commits"]))
        return True
    for line in cat(sha).decode("utf8", "replace").splitlines():
        try: d = json.loads(line)
        except Exception: continue
        if "message" not in d: continue
        b = d.get("gitBranch")
        p = human(d)
        if p:
            if close(): k += 1; samples.append(p)
            x = collections.Counter(); turn += 1
        if b and b != branch:
            if branch is not None: files = {}; k = 0
            branch = b
        if not turn: continue
        c = d["message"].get("content")
        if d.get("type") == "assistant" and isinstance(c, list):
            for q in c:
                if q.get("type") == "tool_use" and q.get("name") == "Bash" and re.search(r"\bgit\b[^\n;|&]*\bcommit\b", str(q.get("input", {}).get("command", ""))):
                    x["commits"] += 1
                    for f in files.values():
                        f.l = [t and (t[0], True) for t in f.l]
                        e = collections.Counter()
                        for t, n in f.d.items(): e[(t[0], True)] += n
                        f.d = e
        r = d.get("toolUseResult")
        if isinstance(r, dict) and r.get("filePath") and r.get("structuredPatch") is not None:
            f = files.setdefault(r["filePath"], Doc())
            if r.get("type") == "create" and r.get("content"): f.l = [(turn, False)] * len(str(r["content"]).splitlines())
            else: apply(f, r["structuredPatch"], turn, x)
            x["edits"] += 1
    close()
random.seed(7); random.shuffle(samples); json.dump(samples, open(prompts_out, "w"))
later = [t for t in turns if t["k"] >= 2]
S = lambda k, ts: sum(t[k] for t in ts)
print("edit turns", len(turns), "of which 2nd or later on the same branch", len(later))
print(f"later turns: since-last = {S('new',later)} lines | HEAD view = {S('head',later)} lines, of which new {S('headnew',later)} | branch view = {S('br',later)} lines")
print(f"HEAD view repeats {1-S('headnew',later)/max(1,S('head',later)):.1%} already shown; HIDES {1-S('headnew',later)/max(1,S('new',later)):.1%} of what is new")
print(f"branch view repeats {1-S('new',later)/max(1,S('br',later)):.1%}")
empty = [t for t in turns if t["new"] and not t["headnew"]]
print(f"turns whose whole output is invisible in the HEAD view: {len(empty)}/{len(turns)} = {len(empty)/len(turns):.1%}")
for lo, hi in ((2,2),(3,3),(4,5),(6,10),(11,999)):
    g = [t for t in later if lo <= t["k"] <= hi]
    if g: print(f"round {lo}-{hi}: n={len(g)} median since-last={st.median(t['new'] for t in g):.0f} branch={st.median(t['br'] for t in g):.0f} per-turn share median={st.median(t['new']/max(1,t['br']) for t in g):.2f}")
per = collections.defaultdict(list)
for t in later: per[t["s"]].append(t)
r = [S("new", v)/max(1, S("br", v)) for v in per.values()]
q = sorted(r); print(f"per-session share (each session weighs the same, n={len(q)}): p25={q[len(q)//4]:.2f} median={st.median(q):.2f} p75={q[3*len(q)//4]:.2f}")
