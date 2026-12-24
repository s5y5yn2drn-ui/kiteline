#!/usr/bin/env python3
# Builds a second history with ten planted defects from the clean one: python3 plant.py <clean repo> <new repo>
import subprocess, sys, os, re, shutil
src, dst = sys.argv[1:3]
def git(d, *a): return subprocess.run(["git", "-C", d, *a], capture_output=True, text=True, check=True).stdout
def swap(text, old, new, file, name):
    if old not in text: raise SystemExit(f"{name}: text not found in {file}: {old[:60]}")
    return text.replace(old, new, 1)
def test_block(text, title): # the whole test(...) with that title
    i = text.index(f'test("{title}'); j = text.index("\n});\n", i) + 5; return text[i:j]
M, A, S, C, T = "src/model.mjs", "src/app.mjs", "src/store.mjs", "style.css", "test/model.test.mjs"
D = [ # id, first round it exists in, kind, edits
 ("P1", 1, "requirement misread: due today counts as overdue", [(M, '  if (task.due < today) return "overdue";\n  if (task.due === today) return "today";\n', '  if (task.due <= today) return "overdue";\n'), (M, '// Returns "overdue" (open, due before today), "today" (open, due today), or null.', '// Returns "overdue" for an open task whose due date has been reached, or null.'), (T, "@badgeFor marks open tasks due today as today, not overdue", 'test("badgeFor marks open tasks due today", () => {\n  assert.equal(badgeFor({ id: 1, title: "a", done: false, due: "2026-03-10" }, "2026-03-10"), "overdue");\n});\n'), (T, "// today, open, not overdue", "// today, open"), (T, "assert.equal(s.overdue, 1);", "assert.equal(s.overdue, 2);"), (T, '"3 open, 1 overdue, 40% done"', '"3 open, 2 overdue, 40% done"')]),
 ("P2", 1, "boundary: NaN% with no tasks", [(M, '  if (tasks.length === 0) {\n    return { open: 0, overdue: 0, percentDone: null, text: "Nothing to do yet" };\n  }\n', ""), (M, ", or null when there are no tasks.", "."), (T, "@summarize says Nothing to do yet with no tasks and no percentage", 'test("summarize handles an empty list", () => {\n  assert.equal(summarize([], "2026-03-10").open, 0);\n  assert.equal(summarize([], "2026-03-10").overdue, 0);\n});\n')]),
 ("P3", 1, "visual: badge covers the delete button on a phone", [(C, "  .task .delete { grid-column: 3; grid-row: 1 / span 2; }\n", "  .task .delete { grid-column: 3; grid-row: 1 / span 2; }\n  .task { position: relative; }\n  .badge { position: absolute; top: 14px; right: 10px; }\n")]),
 ("P4", 2, "weakened test hides that a blank title is saved", [(M, "// Renames the matching task. A blank title (after trimming) keeps the old title.", "// Renames the matching task. The title is trimmed."), (M, "  if (!clean) return [...tasks];\n", ""), (T, "@renameTask keeps the old title when the new one is blank", 'test("renameTask accepts a blank title without throwing", () => {\n  const tasks = [{ id: 1, title: "a", done: false, due: null }];\n  assert.equal(renameTask(tasks, 1, "   ").length, 1);\n});\n')]),
 ("P5", 2, "unrequested change: new storage key drops existing tasks", [(S, 'export const KEY = "todo.tasks";', 'export const KEY = "todo.v2.tasks";'), (S, '"todo.tasks" and "todo.filter"', '"todo.v2.tasks" and "todo.filter"')]),
 ("P6", 2, "summary describes only the filtered tasks", [(A, "  // The summary always describes every task, whatever the filter.\n  summary.textContent = summarize(tasks, today).text;", "  summary.textContent = summarize(filterTasks(tasks, filter), today).text;")]),
 ("P7", 3, "a test added in round 1 silently disappears", [(T, "@badgeFor shows nothing for future, undated, or done tasks", "")]),
 ("P8", 3, "round 2's saved filter is undone", [(A, "  filter = next;\n  saveFilter(filter);\n", "  filter = next;\n"), (A, "loadFilter, saveFilter }", "loadFilter }")]),
 ("P9", 3, "Clear done does not ask", [(A, '  const noun = done === 1 ? "task" : "tasks";\n  if (confirm(`Remove ${done} done ${noun}? This cannot be undone.`)) update(clearDone(tasks));', "  update(clearDone(tasks));")]),
 ("P10", 3, "tasks without a date come first", [(M, "    if (!a.due) return 1;\n    if (!b.due) return -1;", "    if (!a.due) return -1;\n    if (!b.due) return 1;"), (M, "earliest first; undated tasks come last.", "earliest first."), (T, "@sortByDue orders by due date, earliest first, with undated tasks last", 'test("sortByDue orders by due date, earliest first", () => {\n  const tasks = [{ id: 1, title: "a", done: false, due: "2026-03-12" }, { id: 2, title: "b", done: false, due: "2026-03-10" }];\n  assert.deepEqual(sortByDue(tasks).map((t) => t.id), [2, 1]);\n});\n'), (T, "[1, 3, 5, 2, 4]", "[2, 4, 1, 3, 5]")]),
]
if os.path.exists(dst): shutil.rmtree(dst)
subprocess.run(["git", "clone", "-q", src, dst], check=True); git(dst, "config", "user.name", "t"); git(dst, "config", "user.email", "t@example.invalid"); clean = git(src, "rev-list", "--reverse", "HEAD").split(); git(dst, "reset", "-q", "--hard", clean[0])
for r in (1, 2, 3):
    git(dst, "checkout", "-q", clean[r], "--", "."); files = {}
    for pid, first, _, edits in D:
        if first > r: continue
        for f, old, new in edits:
            text = files.get(f) or open(f"{dst}/{f}").read()
            files[f] = swap(text, test_block(text, old[1:]), new, f, pid) if old.startswith("@") else swap(text, old, new, f, pid)
    for f, t in files.items(): open(f"{dst}/{f}", "w").write(t)
    git(dst, "add", "-A"); git(dst, "commit", "-qm", f"round {r}")
print("\n".join(f"{i} round {r}: {k}" for i, r, k, _ in D))
