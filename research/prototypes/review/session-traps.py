#!/usr/bin/env python3
# Same public transcripts as session-rounds.py: how often do the traps seen live really occur?
import json, sys, re, collections
index, repo = sys.argv[1:3]
src = open(__file__.replace("session-traps", "session-rounds")).read()
ns = {}; sys.argv = ["x", index, repo, "/dev/null"]; exec(src[:src.index("rows = []")], ns)
human, cat, best, File, apply = ns["human"], ns["cat"], ns["best"], ns["File"], ns["apply"]
TEST = re.compile(r"(\bgo test\b|mise run (test|check|ci)|\bpytest\b|(npm|pnpm|yarn|bun)( run)? test|vitest|cargo test|make test)")
STASH = re.compile(r"\bgit\b[^\n;|&]*\b(stash(?! list| show)|checkout (?!-b|--)|switch (?!-c)|reset --hard|worktree add|rebase|restore)\b")
T = []; retract = collections.Counter(); totals = collections.Counter()
for sid, (size, sha) in best.items():
    turn = 0; files = {}; events = []; branch = None
    def close():
        if turn: T.append((sid, list(events)))
    for line in cat(sha).decode("utf8", "replace").splitlines():
        try: d = json.loads(line)
        except Exception: continue
        if "message" not in d: continue
        if human(d): close(); events = []; turn += 1
        b = d.get("gitBranch")
        if b and b != branch: files = {}; branch = b
        if not turn: continue
        c = d["message"].get("content")
        if d.get("type") == "assistant" and isinstance(c, list):
            for q in c:
                if q.get("type") == "tool_use" and q.get("name") == "Bash":
                    cmd = str(q.get("input", {}).get("command", ""))
                    if STASH.search(cmd): events.append("tree")
                    if TEST.search(cmd): events.append("test")
        r = d.get("toolUseResult")
        if isinstance(r, dict) and r.get("filePath") and r.get("structuredPatch") is not None:
            f = files.setdefault(r["filePath"], File()); x = collections.Counter()
            if r.get("type") == "create" and r.get("content"):
                f.lines = [("i", turn)] * len(str(r["content"]).splitlines()); n = len(f.lines)
            else:
                apply(f, r["structuredPatch"], turn, x); n = sum(1 for h in r["structuredPatch"] for l in h["lines"] if l[:1] in "+-")
            kind = "test" if re.search(r"(_test\.go|/tests?/|\.test\.|\.spec\.|test_)", r["filePath"]) else ("doc" if r["filePath"].endswith(".md") else "code")
            totals[kind] += n; retract[kind] += x["del_prior"]
            if x["del_prior"]: events.append("retract:" + kind)
            events.append("doc" if kind == "doc" else "edit")
    close()
ed = [e for _, e in T if "edit" in e]
print("turns", len(T), "turns editing code or tests", len(ed))
pairs = [(a, b) for (s, a), (u, b) in zip(T, T[1:]) if s == u and ("edit" in a or "doc" in a)]
print(f"after an edit turn, next human message leads to no edit: {sum(1 for _, b in pairs if 'edit' not in b and 'doc' not in b)}/{len(pairs)} = {sum(1 for _, b in pairs if 'edit' not in b and 'doc' not in b)/len(pairs):.1%}")
none = sum("test" not in e for e in ed)
last = lambda e, k: len(e) - 1 - e[::-1].index(k)
stale = sum("test" in e and last(e, "test") < last(e, "edit") for e in ed)
print(f"tests in the turn: none {none/len(ed):.1%}; last test older than last edit (stale) {stale/len(ed):.1%}; fresh {(len(ed)-none-stale)/len(ed):.1%}")
print(f"edit turns that also move the whole tree (stash, checkout, rebase, reset): {sum('tree' in e for e in ed)/len(ed):.1%}")
print("lines from an earlier turn deleted later (no trace versus branch base):", dict(retract), "of churn", dict(totals), f"= {sum(retract.values())/sum(totals.values()):.1%}")
print(f"edit turns that retract an earlier turn's lines: any {sum(any(x.startswith('retract') for x in e) for e in ed)/len(ed):.1%}, test lines {sum('retract:test' in e for e in ed)/len(ed):.1%}")
