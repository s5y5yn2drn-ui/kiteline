#!/usr/bin/env python3
# 用途：把 push-matrix.sh 的两份 TSV 汇总成按 push.default 分行的表。
# 前置：两份 TSV（2.23 和 2.43）。
# 运行：python3 push-matrix-summary.py push-matrix-2.23.tsv push-matrix-2.43.tsv
import csv
import sys

for path in sys.argv[1:3]:
    rows = list(csv.DictReader(open(path), delimiter="\t"))
    v = rows[0]["ver"]
    print(
        f"## {v}: cell = rc/stdout(E|N)/received(-|o|f|of)/"
        "bogus(U=no-upstream,T=triangular,N=nothing,C=contacted)"
    )
    for up in ("no", "yes"):
        for au in ("no", "yes"):
            print(f"upstream={up} autoSetupRemote={au}")
            cols = [
                (pr, rs)
                for pr in ("none", "pushDefault=fork", "pushDefault=origin", "branch.pushRemote=fork")
                for rs in ("none", "push", "mirror")
            ]
            print(
                "pd\\(pr,rs) | "
                + " | ".join(
                    f'{pr.replace("pushDefault=", "pD=").replace("branch.pushRemote=", "bPR=")},{rs}'
                    for pr, rs in cols
                )
            )
            for pd in ("unset", "simple", "upstream", "current", "matching", "nothing"):
                cells = []
                for pr, rs in cols:
                    r = [
                        x
                        for x in rows
                        if x["push.default"] == pd
                        and x["upstream"] == up
                        and x["pushremote"] == pr
                        and x["refspec"] == rs
                        and x["autoSetup"] == au
                    ][0]
                    rec = {"none": "-", "origin": "o", "fork": "f", "origin,fork": "of"}[r["received"]]
                    b = {
                        "no-upstream": "U",
                        "triangular": "T",
                        "nothing": "N",
                        "contacted": "C",
                        "ok": "ok",
                    }.get(r["bogus_class"], "?")
                    cells.append(f"{r['rc']}/{'E' if r['stdout'] == 'empty' else 'N'}/{rec}/{b}")
                print(f"{pd} | " + " | ".join(cells))
