#!/usr/bin/env python3
"""Who waited for whom, and why: published Claude Code transcripts, aggregate statistics only.

turn-waits.py INDEX BARE_REPO
Every human input is attributed to what the agent was doing when it arrived: finished turn,
open question, plan awaiting approval, or still working (queued / interrupted).
"""
import collections, datetime, json, re, statistics as st, sys
P = __file__.replace("attention/turn-waits.py", "review/session-rounds.py")
src = open(P).read(); index, repo = sys.argv[1:3]; sys.argv = ["x", index, repo, "/dev/null"]
ns = {"__name__": "x", "__file__": P}; exec(src[: src.index("rows = []")], ns)
human, cat, best = ns["human"], ns["cat"], ns["best"]
ts = lambda d: datetime.datetime.fromisoformat(d["timestamp"].replace("Z", "+00:00")).timestamp() if d.get("timestamp") else None
kinds = collections.Counter(); wait = collections.defaultdict(list); final = []; redirect = collections.Counter(); spans = []; back = []
for sid, (size, sha) in best.items():
    last_text = ""; last_t = None; open_tools = {}; started = None; working = False; first = end = None; prev_human = None
    for line in cat(sha).decode("utf8", "replace").splitlines():
        try: d = json.loads(line)
        except Exception: continue
        if d.get("isSidechain") or "message" not in d: continue
        t = ts(d); m = d["message"].get("content")
        if t: first = first or t; end = t
        if d.get("type") == "assistant":
            for b in m if isinstance(m, list) else []:
                if b.get("type") == "text": last_text = b["text"]
                if b.get("type") == "tool_use": open_tools[b["id"]] = (b["name"], t)
            stop = d["message"].get("stop_reason"); working = stop == "tool_use" or (stop is None and working); last_t = t or last_t
            continue
        if isinstance(m, list):
            for b in m:
                if b.get("type") == "tool_result":
                    name, t0 = open_tools.pop(b["tool_use_id"], ("?", None)); body = json.dumps(b.get("content", ""))
                    rejected = "doesn't want to proceed" in body or "user rejected" in body.lower()
                    if name in ("AskUserQuestion", "ExitPlanMode"):
                        k = "question" if name == "AskUserQuestion" else "plan"; kinds[k] += 1; redirect[k + (":no" if rejected else ":yes")] += 1
                        if t and t0: wait[k].append(t - t0)
                    elif rejected: kinds["permission refused"] += 1
        text = human(d)
        if text:
            if prev_human is None: kinds["first prompt"] += 1
            elif open_tools and working: kinds["while working"] += 1
            else:
                kinds["finished turn"] += 1
                if t and last_t: wait["finished"].append(t - last_t); final.append((t - last_t, len(last_text), last_text.rstrip().endswith("?")))
            prev_human = t; open_tools = {} ; working = False
    if first and end: spans.append((first, end))
print("sessions", len(best)); print(dict(kinds)); print(dict(redirect))
q = lambda v, p: sorted(v)[min(len(v) - 1, int(p * len(v)))]
for k, v in wait.items():
    print(f"{k:10s} n={len(v)} p25={q(v,.25):.0f}s p50={q(v,.5):.0f}s p75={q(v,.75):.0f}s p90={q(v,.9):.0f}s  >3min={sum(x>180 for x in v)/len(v):.0%} >1h={sum(x>3600 for x in v)/len(v):.0%}  sum={sum(v)/3600:.0f}h")
print("final message chars p50/p75/p90:", [q([f[1] for f in final], p) for p in (.5, .75, .9)], "ends with a question mark:", f"{sum(f[2] for f in final)/len(final):.0%}")
