#!/usr/bin/env python3
# Turn statistics over openly published personal agent sessions (dataclaw exports). Prints aggregates only.
# python3 traces-turns.py name=file.jsonl ...
import json, re, sys, collections, statistics as st
EDIT = {"edit", "write", "multiedit", "notebookedit", "apply_patch", "replace", "write_file", "edit_file", "write_to_file", "patch"}; RUN = {"bash", "exec_command", "shell_command", "run_shell_command", "shell", "exec", "run_command"}
SKIP = ("<command-", "<local-command", "Caveat:", "[Request interrupted", "<task-notification", "<bash-", "<system-reminder", "This session is being continued", "<teammate-message", "Stop hook feedback", "<environment_context", "# AGENTS.md", "<user_instructions", "<turn_aborted", "<permissions", "Warning:")
COMMIT = re.compile(r"\bgit\b[^\n;|&]*\bcommit\b"); ADD = re.compile(r"\bgit\b[^\n;|&]*\badd\b"); PUSH = re.compile(r"\bgit\b[^\n;|&]*\bpush\b"); TREE = re.compile(r"\bgit\b[^\n;|&]*\b(stash(?! list| show)|checkout(?! -b)|switch(?! -c)|reset|rebase|restore|cherry-pick|merge|worktree add)\b")
STAT = re.compile(r"(\d+) files? changed"); SHA = re.compile(r"\[[^\]\n]*\b[0-9a-f]{7,40}\] ")
seen = set(); pooled = collections.Counter()
def paths(q):
    i = q.get("input"); 
    if isinstance(i, str): return [i] if len(i) < 400 and "\n" not in i else re.findall(r"^\*\*\* (?:Update|Add|Delete) File: (.+)$", i, re.M)
    if not isinstance(i, dict): return []
    p = i.get("patch") or i.get("input") or i.get("patchText")
    if isinstance(p, str) and "***" in p: return re.findall(r"^\*\*\* (?:Update|Add|Delete) File: (.+)$", p, re.M)
    return [x for k in ("file_path", "path", "filePath", "notebook_path") if isinstance(x := i.get(k), str)][:1]
def command(q): i = q.get("input"); v = i if isinstance(i, str) else (i or {}).get("command") or (i or {}).get("cmd") or ""; return v if isinstance(v, str) else " ".join(map(str, v)) if isinstance(v, list) else ""
def output(q): o = q.get("output"); return o if isinstance(o, str) else json.dumps(o, ensure_ascii=False) if o else ""
print("name           sessions users_turns edit_turns | commit_in  gone_all | add  push tree | next_no_edit | files_ok/known")
for arg in sys.argv[1:]:
    name, file = arg.split("=", 1); c = collections.Counter(); per = []; span = set()
    for l in open(file, errors="replace"):
        try: d = json.loads(l)
        except Exception: continue
        sid = d.get("session_id"); 
        if sid in seen: c["duplicate"] += 1; continue
        seen.add(sid); turns = []; talking = False
        for m in d.get("messages") or []:
            if m.get("role") == "user":
                t = m.get("content"); t = t if isinstance(t, str) else ""
                if not t.strip() or t.lstrip().startswith(SKIP): continue
                if not talking: turns.append(dict(e=[], commits=[], add=0, push=0, tree=0, stat=[]))
                talking = True; continue
            talking = False
            if not turns: continue
            t = turns[-1]
            for q in m.get("tool_uses") or []:
                k = str(q.get("tool", "")).lower()
                if k in EDIT and q.get("status") != "error": t["e"] += paths(q)
                elif k in RUN:
                    s = command(q); t["add"] |= bool(ADD.search(s)); t["push"] |= bool(PUSH.search(s)); t["tree"] |= bool(TREE.search(s))
                    if COMMIT.search(s): t["commits"].append(len(t["e"])); o = output(q); f = STAT.search(o); t["stat"].append(int(f[1]) if f and SHA.search(o) else None)
        if len(turns) < 2: c["single turn sessions"] += 1; continue
        ed = [t for t in turns if t["e"]]; c["sessions"] += 1; c["turns"] += len(turns); c["edit"] += len(ed); span.add(str(d.get("start_time"))[:7])
        for a, b in zip(turns, turns[1:]):
            if a["e"]: c["pairs"] += 1; c["quiet"] += not b["e"]
        for t in ed:
            c["commit"] += bool(t["commits"]); gone = bool(t["commits"]) and max(t["commits"]) == len(t["e"]); c["gone"] += gone
            for k in ("add", "push", "tree"): c[k] += t[k]
            if gone and any(t["stat"]): c["known"] += 1; c["files_ok"] += sum(x or 0 for x in t["stat"]) >= len(set(t["e"]))
        if len(ed) > 1: per.append(sum(bool(t["commits"]) and max(t["commits"]) == len(t["e"]) for t in ed) / len(ed))
    if not c["edit"]: print(name, dict(c)); continue
    pc = lambda k, n="edit": f"{c[k]/max(1,c[n]):.0%}"
    print(f"{name:14} {c['sessions']:8} {c['turns']:11} {c['edit']:10} | {pc('commit'):>9} {pc('gone'):>9} | {pc('add'):>4} {pc('push'):>4} {pc('tree'):>4} | {pc('quiet','pairs'):>12} | {c['files_ok']}/{c['known']}   dup {c['duplicate']} single {c['single turn sessions']} per-session mean {st.mean(per) if per else 0:.0%} months {min(span)}..{max(span)}")
    pooled.update(c)
print("pooled", {k: pooled[k] for k in ("sessions", "turns", "edit", "gone")}, f"gone {pooled['gone']/pooled['edit']:.0%}")
