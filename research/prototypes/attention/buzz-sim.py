#!/usr/bin/env python3
"""How often a phone buzzes under different rules. Turn lengths come from published sessions.

buzz-sim.py INDEX BARE_REPO
Model: N agents work for an empirical turn length, then wait. The person is away, answers a buzz after an
exponential delay, clears everything waiting (45 s each), and leaves again.
"""
import json, random, statistics as st, sys
P = __file__.replace("buzz-sim.py", "turn-waits.py"); src = open(P).read().replace("__file__", "P"); exec(src[: src.index("kinds =")])
turns = []
for sid, (size, sha) in best.items():
    start = last = None
    for line in cat(sha).decode("utf8", "replace").splitlines():
        try: d = json.loads(line)
        except Exception: continue
        if d.get("isSidechain") or "message" not in d: continue
        t = ts(d)
        if human(d):
            if start and last and last > start: turns.append(last - start)
            start, last = t, None
        elif d["type"] == "assistant" and t: last = t
turns = [t for t in turns if t < 4 * 3600]; q = lambda v, p: sorted(v)[int(p * len(v))]
print("turns", len(turns), "p25/p50/p75/p90 s", [round(q(turns, p)) for p in (.25, .5, .75, .9)])
def run(n, rule, react, hours=2000, handle=45, digest=1800):
    rnd = random.Random(7); ready = [rnd.choice(turns) for _ in range(n)]; t = 0; buzz = visits = 0; waits = []; end = hours * 3600
    while t < end:
        first = max(t, min(ready))                         # the queue becomes non-empty while nobody is here
        seen = (first // digest + 1) * digest if rule == "digest" else first
        come = seen + rnd.expovariate(1 / react)
        if rule == "each": buzz += sum(1 for r in ready if r <= come)
        elif rule == "each60": # the common "coalesce within a minute" variant
            last = -1e9
            for r in sorted(x for x in ready if x <= come):
                if r - last > 60: buzz += 1; last = r
        else: buzz += 1
        visits += 1; t = come
        while min(ready) <= t:
            i = ready.index(min(ready)); waits.append(t - ready[i]); t += handle; ready[i] = t + rnd.choice(turns)
    return buzz / hours, visits / hours, len(waits) / hours, st.mean(waits) / 60, st.median(waits) / 60
for react in (120, 600, 1800):
    print(f"\nanswers a buzz after {react//60} min on average\n agents  rule     buzz/h  visits/h  handled/h  mean wait min  median")
    for n in (3, 6, 10):
        for rule in ("each", "each60", "edge", "digest"):
            r = run(n, rule, react); print(f" {n:4d}    {rule:7s} {r[0]:6.1f} {r[1]:8.1f} {r[2]:9.1f} {r[3]:12.1f} {r[4]:10.1f}")
