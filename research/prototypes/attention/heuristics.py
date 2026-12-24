#!/usr/bin/env python3
"""Score 'is it waiting for me?' heuristics on recorded sessions against ground truth.

Ground truth per CLI: the scripted endpoint log (request in flight = working; tool call returned but not yet
approved = waiting; final text returned = waiting) or, for Claude, its own OSC 7501 reports, which were checked
against hooks. Heuristics see only what a terminal sees: output bytes, titles, bells, process samples, input.
"""
import json, re, sys, os, bisect

REC, LOG = sys.argv[1], sys.argv[2]
ST = re.compile(r"\x1b\]7501;([^\x07\x1b]*)")

def load(name):
    return [json.loads(l) for l in open(f"{REC}/{name}.jsonl")]

def truth_from_7501(evs):
    """root state timeline -> [(t, waiting?)]"""
    out = []
    for e in evs:
        if e["k"] != "o":
            continue
        for m in ST.finditer(e["d"]):
            kv = dict(p.split("=", 1) for p in m.group(1).split(":") if "=" in p)
            if "id" in kv or "state" not in kv or kv["state"] == "clear":
                continue
            out.append((e["t"], kv["state"] != "working", kv["state"]))
    return out

def truth_from_log(evs, log):
    t0 = next(e["meta"]["t0"] for e in evs if e.get("meta"))
    end = evs[-1]["t"]
    rq = [dict(x, t=x["w"] - t0) for x in log if 0 <= x["w"] - t0 <= end]
    starts = {x["n"]: x for x in rq if x["ev"] == "start" and x.get("main")}
    ends = {x["n"]: x for x in rq if x["ev"] in ("end", "abort")}
    out = [(0.0, True, "idle")]
    enters = [e["t"] for e in evs if e["k"] == "i" and e["d"] == "<Enter>"]
    for n, s in sorted(starts.items()):
        # work starts at the Enter that caused the request
        i = bisect.bisect_right(enters, s["t"]) - 1
        ts = enters[i] if i >= 0 and s["t"] - enters[i] < 3 else s["t"]
        out.append((ts, False, "working"))
        if n in ends:
            out.append((ends[n]["t"], True, "tool" if s["plan"] in ("tool", "custom") else "done"))
    return out

def state_at(tl, t):
    s = True
    for x in tl:
        if x[0] <= t: s = x[1]
        else: break
    return s

def quiet_detector(evs, q, ignore_title=False):
    """waiting := no output for q seconds since the last input or output"""
    outs = []
    for e in evs:
        if e["k"] == "o":
            d = e["d"]
            if ignore_title: d = re.sub(r"\x1b\][02];[^\x07\x1b]*(\x07|\x1b\\)", "", d)
            if d: outs.append(e["t"])
        elif e["k"] == "i": outs.append(e["t"])
    return lambda t: (lambda i: i < 0 or t - outs[i] >= q)(bisect.bisect_right(outs, t) - 1)

def cpu_detector(evs, win, thr):
    ps = [(e["t"], e["cpu"]) for e in evs if e["k"] == "p"]
    ts = [p[0] for p in ps]
    def f(t):
        i = bisect.bisect_right(ts, t) - 1; j = bisect.bisect_right(ts, t - win) - 1
        if i <= 0 or j < 0 or i == j: return False
        return (ps[i][1] - ps[j][1]) / 100 / (ts[i] - ts[j]) < thr
    return f

def child_detector(evs):
    ps = [(e["t"], e["n"]) for e in evs if e["k"] == "p"]; ts = [p[0] for p in ps]
    base = min(n for _, n in ps[8:]) if len(ps) > 8 else 1
    return lambda t: ps[max(0, bisect.bisect_right(ts, t) - 1)][1] <= base

def score(evs, tl, det, dt=0.25, grace=0.0):
    t = tl[1][0] if len(tl) > 1 else 0; end = evs[-1]["t"]
    tp = fp = fn = tn = 0
    # episode view: each waiting interval should raise exactly one alert; each alert raised while working is false
    alerts = 0; false_alerts = 0; lat = []; prev = False; wait_since = None; got = True; missed = 0
    while t < end:
        w, d = state_at(tl, t), det(t)
        tp += w and d; fp += (not w) and d; fn += w and not d; tn += (not w) and not d
        if w and wait_since is None: wait_since, got = t, False
        if not w and wait_since is not None:
            missed += not got; wait_since = None
        if d and not prev:
            alerts += 1
            if not w: false_alerts += 1
        if w and d and not got: lat.append(t - wait_since); got = True
        prev = d; t += dt
    return dict(tp=tp, fp=fp, fn=fn, tn=tn, alerts=alerts, false=false_alerts, missed=missed, lat=lat)

names = sorted(f[:-6] for f in os.listdir(REC) if f.endswith(".jsonl"))
log = [json.loads(l) for l in open(LOG)]
data = []
for n in names:
    if n.startswith("b-") or "clean0" in n: continue
    evs = load(n)
    tl = truth_from_7501(evs) if n.startswith(("claude", "recap")) else truth_from_log(evs, log)
    if sum(1 for x in tl if not x[1]) < 1: continue
    data.append((n, evs, tl))
print("sessions", len(data), [d[0] for d in data], "seconds", round(sum(d[1][-1]["t"] for d in data)))
dets = [("quiet 1s", lambda e: quiet_detector(e, 1)), ("quiet 3s", lambda e: quiet_detector(e, 3)), ("quiet 5s", lambda e: quiet_detector(e, 5)), ("quiet 10s", lambda e: quiet_detector(e, 10)),
        ("quiet 3s, ignore titles", lambda e: quiet_detector(e, 3, True)), ("cpu<5% over 3s", lambda e: cpu_detector(e, 3, .05)), ("cpu<2% over 3s", lambda e: cpu_detector(e, 3, .02)), ("no extra child", child_detector),
        ("OSC 7501", lambda e: (lambda tl: (lambda t: bool(tl) and state_at(tl, t)))(truth_from_7501(e)))]
print(f"{'detector':26} {'recall':>7} {'precis':>7} | {'alerts':>6} {'false':>6} {'missed':>6} {'med lat':>8}")
for dn, mk in dets:
    tot = dict(tp=0, fp=0, fn=0, tn=0, alerts=0, false=0, missed=0, lat=[])
    per = {}
    for n, evs, tl in data:
        r = score(evs, tl, mk(evs)); per[n] = r
        for k in tot: tot[k] += r[k]
    L = sorted(tot["lat"])
    print(f"{dn:26} {tot['tp']/max(1,tot['tp']+tot['fn']):7.2%} {tot['tp']/max(1,tot['tp']+tot['fp']):7.2%} | {tot['alerts']:6} {tot['false']:6} {tot['missed']:6} {L[len(L)//2] if L else -1:8.2f}")
    if "-v" in sys.argv:
        for n, r in per.items(): print("     ", n, {k: v for k, v in r.items() if k != "lat"})
