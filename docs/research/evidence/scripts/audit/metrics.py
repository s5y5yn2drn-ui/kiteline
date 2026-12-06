#!/usr/bin/env python3
# 用途：按功能汇总源码行、测试行、提交数和修复提交数（功能清单的量法）。
# 前置：Kiteline 仓库在要统计的提交上的检出；follow.sh 的输出目录；功能归属表 data/feature-map.txt。
# 运行：python3 -I metrics.py <检出目录> <follow 输出目录> <feature-map.txt> <该提交的提交时间，ISO 格式> [files]
#       不带 files 时每个功能一行；带 files 时每个文件一行。
"""Per-feature size and churn.

usage: python3 -I metrics.py <repo-worktree> <follow-dir> <feature-map> <head-iso-date>
follow-dir holds one file per tracked path ('/' -> '__') with lines
'<hash> <committer-iso-date> <subject>' from `git log --follow -M`.
"""
import os, subprocess, sys
from datetime import datetime, timedelta

repo, follow, fmap, head = sys.argv[1:5]
head = datetime.fromisoformat(head)
d30, d90 = head - timedelta(days=30), head - timedelta(days=90)
files = subprocess.run(["git", "-C", repo, "ls-files"], capture_output=True, text=True).stdout.split()
rules = []
order = []
for line in open(fmap):
    line = line.strip()
    if not line or line.startswith("#"):
        continue
    f, k, p = line.split("|")
    rules.append((f, k, p))
    if f not in order:
        order.append(f)
assign = {}
for path in files:
    best = None
    for f, k, p in rules:
        if path.startswith(p) and (best is None or len(p) > len(best[2])):
            best = (f, k, p)
    if best:
        assign[path] = best[:2]

def lines(path):
    if path.endswith((".svg", ".png", ".ico", ".woff", ".woff2")):
        return 0
    with open(os.path.join(repo, path), "rb") as fh:
        return fh.read().count(b"\n")

def commits(path):
    out = {}
    try:
        for l in open(os.path.join(follow, path.replace("/", "__"))):
            h, d, s = l.rstrip("\n").split(" ", 2)
            out[h] = (datetime.fromisoformat(d), s)
    except FileNotFoundError:
        pass
    return out

mode = sys.argv[5] if len(sys.argv) > 5 else "table"
if mode == "files":
    print("path\tfeature\tkind\tlines\tcommits\tfix")
    for p in sorted(assign):
        c = commits(p)
        print(f"{p}\t{assign[p][0]}\t{assign[p][1]}\t{lines(p)}\t{len(c)}\t{sum(1 for d,s in c.values() if s.startswith('fix'))}")
    sys.exit()
print("feature\tsrc_files\tsrc_lines\ttest_files\ttest_lines\tcommits_all\tcommits_90d\tcommits_30d\tfix_all\tfix_90d\tfix_30d\tlast_change")
for f in order:
    src = [p for p, a in assign.items() if a == (f, "S")]
    tst = [p for p, a in assign.items() if a == (f, "T")]
    cs = {}
    for p in src + tst:
        cs.update(commits(p))
    fix = {h: v for h, v in cs.items() if v[1].startswith("fix")}
    n = lambda m, since: sum(1 for d, s in m.values() if d >= since)
    last = max((d for d, s in cs.values()), default=None)
    print("\t".join(map(str, [f, len(src), sum(map(lines, src)), len(tst), sum(map(lines, tst)),
        len(cs), n(cs, d90), n(cs, d30), len(fix), n(fix, d90), n(fix, d30),
        last.date().isoformat() if last else "-"])))
