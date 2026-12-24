#!/usr/bin/env python3
# How much of the accumulated change is new in each round, for exports that keep full edit inputs. Aggregates only.
import json, sys, collections, difflib, statistics as st, importlib.util, io, contextlib
spec = importlib.util.spec_from_file_location("t", __file__.replace("reread", "turns")); T = importlib.util.module_from_spec(spec); argv = sys.argv; sys.argv = ["x"]
with contextlib.redirect_stdout(io.StringIO()):
    try: spec.loader.exec_module(T)
    except ZeroDivisionError: pass
def delta(q): # -> [(path, removed lines, added lines, whole)]
    i = q.get("input"); k = str(q.get("tool", "")).lower()
    if not isinstance(i, dict): return []
    p = i.get("patch") or i.get("input") or i.get("patchText")
    if isinstance(p, str) and "*** " in p:
        out = []; cur = None
        for l in p.splitlines():
            if l.startswith("*** ") and " File: " in l: cur = (l.split(" File: ", 1)[1], [], [], l.startswith("*** Add")); out.append(cur)
            elif cur and l[:1] == "+": cur[2].append(l[1:])
            elif cur and l[:1] == "-": cur[1].append(l[1:])
        return out
    path = (T.paths(q) or [None])[0]
    if not path: return []
    edits = i.get("edits") if isinstance(i.get("edits"), list) else [i]; out = []
    for e in edits:
        old, new = (e.get(a) if e.get(a) is not None else e.get(b) for a, b in (("old_string", "oldString"), ("new_string", "newString")))
        if isinstance(new, str) and isinstance(old, str):
            rem, add = [], []
            for l in difflib.ndiff(old.splitlines(), new.splitlines()) if len(old) + len(new) < 60000 else []:
                if l[:2] == "- ": rem.append(l[2:])
                elif l[:2] == "+ ": add.append(l[2:])
            out.append((path, rem, add, False))
        elif isinstance(i.get("content"), str): out.append((path, None, i["content"].splitlines(), True))
    return out
R = []; per = {}
for arg in argv[1:]:
    name, file = arg.split("=", 1)
    for l in open(file, errors="replace"):
        try: d = json.loads(l)
        except Exception: continue
        if d.get("session_id") in T.seen: continue
        T.seen.add(d.get("session_id")); mine = {}; gone = collections.defaultdict(collections.Counter); turn = 0; new = 0; prior = 0; talking = False; rows = []
        def close():
            if turn and new: rows.append((turn, new, sum(sum(c.values()) for c in mine.values()) + sum(sum(c.values()) for c in gone.values()), prior))
        for m in d.get("messages") or []:
            if m.get("role") == "user":
                t = m.get("content")
                if not isinstance(t, str) or not t.strip() or t.lstrip().startswith(T.SKIP): continue
                if not talking: close(); turn += 1; new = prior = 0; fresh = collections.defaultdict(collections.Counter)
                talking = True; continue
            talking = False
            if not turn: continue
            for q in m.get("tool_uses") or []:
                if str(q.get("tool", "")).lower() not in T.EDIT or q.get("status") == "error": continue
                for path, rem, add, whole in delta(q):
                    have = mine.setdefault(path, collections.Counter())
                    if whole and rem is None: want = collections.Counter(add); rem = list((have - want).elements()); add = list((want - have).elements())
                    for x in rem:
                        if fresh[path][x]: fresh[path][x] -= 1; have[x] -= 1; new -= 1
                        elif have[x] > 0: have[x] -= 1; prior += 1; new += 1
                        else: gone[path][x] += 1; new += 1
                    for x in add: have[x] += 1; fresh[path][x] += 1; new += 1
        close(); later = [r for r in rows[1:] if r[2] > 0]
        if later: per.setdefault(name, []).append((sum(r[1] for r in later) / max(sum(r[2] for r in later), 1), later))
for name, s in per.items():
    q = sorted(min(1, x) for x, _ in s); L = [r for _, l in s for r in l]
    print(f"{name:8} sessions {len(q)} later edit turns {len(L)} | new/accumulated per session p25 {q[len(q)//4]:.0%} median {st.median(q):.0%} p75 {q[3*len(q)//4]:.0%} | pooled {sum(r[1] for r in L)/sum(r[2] for r in L):.0%} | median new {st.median(r[1] for r in L):.0f} lines, accumulated {st.median(r[2] for r in L):.0f} | turns removing earlier lines {sum(r[3] > 0 for r in L)/len(L):.0%}")
