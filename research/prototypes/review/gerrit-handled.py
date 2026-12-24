#!/usr/bin/env python3
# Does "the commented lines changed afterwards" predict "the author says it is done"? Public Go Gerrit, read-only.
import json, re, sys, time, urllib.request, urllib.parse, collections
host = "https://go-review.googlesource.com"; src, out, want = sys.argv[1], sys.argv[2], int(sys.argv[3])
def get(path):
    for attempt in range(3):
        try:
            time.sleep(0.25)
            with urllib.request.urlopen(host + path, timeout=40) as r: return json.loads(r.read().decode()[4:])
        except Exception as e: last = e; time.sleep(2 * (attempt + 1))
    raise last
changes = list(dict.fromkeys(json.loads(l)["change"] for l in open(src))); rows = []
DONE = re.compile(r"^\s*(done|fixed|ack.*done|removed|added|changed|renamed|updated|moved|reworded|good (catch|point|idea).*)\b", re.I)
for c in changes:
    if len(rows) >= want: break
    try:
        info = get(f"/changes/{c}/detail?o=CURRENT_REVISION"); owner = info["owner"]["_account_id"]
        final = info["revisions"][info["current_revision"]]["_number"]; allc = get(f"/changes/{c}/comments")
    except Exception as e: print("skip", c, e, file=sys.stderr); continue
    for path, items in allc.items():
        if path.startswith("/"): continue
        kids = collections.defaultdict(list)
        for i in items: kids[i.get("in_reply_to")].append(i)
        for root in kids[None]:
            if root["author"]["_account_id"] == owner or not root.get("line") or root.get("side") == "PARENT" or root["patch_set"] >= final: continue
            replies, q = [], [root["id"]]
            while q:
                for k in kids.get(q.pop(), []): replies.append(k); q.append(k["id"])
            mine = [r for r in replies if r["author"]["_account_id"] == owner]
            label = "done" if any(DONE.search(r["message"]) for r in mine) else ("replied" if mine else "silent")
            try: d = get(f"/changes/{c}/revisions/{final}/files/{urllib.parse.quote(path, safe='')}/diff?base={root['patch_set']}")
            except Exception: continue
            line, a, near = root["line"], 0, None; start = (root.get("range") or {}).get("start_line", line)
            for chunk in d.get("content", []):
                if "ab" in chunk: a += len(chunk["ab"]); continue
                if "skip" in chunk: a += chunk["skip"]; continue
                n = len(chunk.get("a", [])); lo, hi = a + 1, a + max(n, 1); a += n
                if chunk.get("due_to_rebase"): continue
                dist = max(0, lo - line, start - hi); near = dist if near is None else min(near, dist)
            rows.append(dict(change=c, label=label, near=near, suggestion=len(root["message"])))
    json.dump(rows, open(out, "w"))
json.dump(rows, open(out, "w")); print("threads", len(rows), collections.Counter(r["label"] for r in rows))
for label in ("done", "replied", "silent"):
    g = [r for r in rows if r["label"] == label]
    if g: print(label, len(g), {f"within {k}": f"{sum(r['near'] is not None and r['near'] <= k for r in g)/len(g):.0%}" for k in (0, 3, 10)}, f"file unchanged {sum(r['near'] is None for r in g)/len(g):.0%}")
