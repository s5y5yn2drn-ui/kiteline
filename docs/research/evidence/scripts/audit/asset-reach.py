#!/usr/bin/env python3
# 用途：沿网页构建产物的导入关系，统计从 index.html 可达的资源，以及去掉某个入口块之后不再可达的部分。
# 前置：一份构建好的 packages/web/dist（`pnpm build` 的产物）。
# 运行：python3 asset-reach.py <dist 目录> <块名前缀，例如 mermaid-diagram>
import os
import re
import sys

dist, prefix = sys.argv[1], sys.argv[2]
assets = os.path.join(dist, "assets")
names = set(os.listdir(assets))
ref = re.compile(r"[A-Za-z0-9_.~-]+\.(?:js|css)")


def refs(name):
    if not name.endswith((".js", ".css")):
        return set()
    with open(os.path.join(assets, name), encoding="utf-8", errors="replace") as fh:
        text = fh.read()
    return {m for m in ref.findall(text) if m in names and m != name}


def reach(roots, skip=()):
    seen, todo = set(), [r for r in roots if r not in skip]
    while todo:
        n = todo.pop()
        if n in seen:
            continue
        seen.add(n)
        todo.extend(r for r in refs(n) if r not in seen and r not in skip)
    return seen


with open(os.path.join(dist, "index.html"), encoding="utf-8") as fh:
    roots = {m for m in ref.findall(fh.read()) if m in names}
size = lambda group: sum(os.path.getsize(os.path.join(assets, n)) for n in group)
everything = reach(roots)
entry = {n for n in names if n.startswith(prefix)}
without = reach(roots, skip=entry)
only = everything - without
print(f"assets total: {len(names)} files, {size(names)} bytes")
print(f"reachable from index.html: {len(everything)} files, {size(everything)} bytes")
print(f"entry chunks matching '{prefix}': {sorted(entry)}")
print(f"reachable only through them: {len(only)} files, {size(only)} bytes")
print(f"share of reachable bytes: {size(only) / size(everything) * 100:.1f}%")
