#!/usr/bin/env python3
# Kiteline's own history: machine interleaving, and which commits each fix corrects (blame of the lines it removes).
import subprocess, sys, re, collections, statistics as st, json
repo, tip, since = sys.argv[1:4]
def git(*a): return subprocess.run(["git", "-C", repo, *a], capture_output=True, text=True, errors="replace").stdout
L = [l.split("\t") for l in git("log", "--reverse", "--format=%H\t%ct\t%ai\t%s", tip).splitlines()]; idx = {l[0]: i for i, l in enumerate(L)}; T = [int(l[1]) for l in L]; Z = [l[2][-5:] for l in L]
sw = sum(a != b for a, b in zip(Z, Z[1:])); print("commits", len(L), dict(collections.Counter(Z)), "switches of machine zone between neighbours", sw)
days = collections.defaultdict(set)
for l in L: days[l[2][:10]].add(l[2][-5:])
print("active days", len(days), "days with both zones", sum(len(v) > 1 for v in days.values()))
runs = []; cur = 1
for a, b in zip(Z, Z[1:]):
    if a == b: cur += 1
    else: runs.append(cur); cur = 1
runs.append(cur); print("run lengths: median", st.median(runs), "max", max(runs)); bym = collections.defaultdict(collections.Counter)
for l in L: bym[l[2][:7]][l[2][-5:]] += 1
print({k: dict(v) for k, v in bym.items()})
code = re.compile(r"\.(ts|tsx|mjs|c|h|rs|css|sh|ps1|go|patch)$"); rows = []
for l in L:
    if l[2] < since or not re.match(r"(fix|perf|refactor|feat)", l[3]): continue
    par = l[0] + "^"; hit = collections.Counter(); size = 0
    for d in git("diff", "--numstat", "--no-renames", par, l[0]).splitlines(): a, b, p = d.split("\t"); size += (int(a) + int(b)) if a != "-" and code.search(p) and "/test/" not in p else 0
    path = None
    for d in git("diff", "-U0", "--no-renames", par, l[0]).splitlines():
        if d.startswith("--- a/"): path = d[6:]
        elif d.startswith("--- "): path = None
        m = re.match(r"@@ -(\d+)(?:,(\d+))? ", d)
        if m and path and code.search(path) and "/test/" not in path and (n := int(m[2] or 1)):
            for b in git("blame", "-s", "-w", "--porcelain", "-L", f"{m[1]},+{n}", par, "--", path).splitlines():
                if re.match(r"[0-9a-f]{40} \d+ \d+", b): hit[b[:40]] += 1
    i = idx[l[0]]; top = hit.most_common(1); rows.append(dict(sha=l[0][:7], subject=l[3], size=size, removed=sum(hit.values()), origins=len(hit), from_sha=top[0][0][:7] if top else None, from_subject=L[idx[top[0][0]]][3] if top and top[0][0] in idx else None, share=top[0][1] / sum(hit.values()) if top else 0, hours=(T[i] - T[idx[top[0][0]]]) / 3600 if top and top[0][0] in idx else None, commits=i - idx[top[0][0]] if top and top[0][0] in idx else None, other_machine=top and top[0][0] in idx and Z[idx[top[0][0]]] != Z[i]))
json.dump(rows, open(sys.argv[4], "w"), indent=1, ensure_ascii=False)
for kind in ("fix", "refactor", "perf", "feat"):
    g = [r for r in rows if r["subject"].startswith(kind)]; h = [r for r in g if r["hours"] is not None]
    if h: print(kind, len(g), "with traced lines", len(h), "| main origin lag hours p25/median/p75", [round(x, 1) for x in st.quantiles([r["hours"] for r in h], n=4)] if len(h) > 1 else "", "| within 24h", sum(r["hours"] <= 24 for r in h), "within 5 commits", sum(r["commits"] <= 5 for r in h), "| corrects code from the other machine zone", sum(bool(r["other_machine"]) for r in h), "| adds only", len(g) - len(h))
sizes = [r["size"] for r in rows]; print("non-test code lines per commit: median", st.median(sizes), "p75", st.quantiles(sizes, n=4)[2])
