// Every rule: view(ctx) -> {files, omitted} and mark(ctx, view, paths?) . ctx = {s, snap, wt, now, shared}
import { createHash } from "node:crypto";
import { blobs, capture, writeTree, patch, head, mergeBase, treeOf, upstream, git, emptyTree } from "./git.mjs";
const paths = (f) => (f.oldPath && f.oldPath !== f.path && f.status === "R" ? [f.oldPath, f.path] : [f.path]);
// Move only the displayed files of a tree forward to the displayed content.
const advance = (s, tree, shown, files) => { const from = blobs(s, tree), to = blobs(s, shown); for (const f of files) for (const p of paths(f)) to.has(p) ? from.set(p, to.get(p)) : from.delete(p); return writeTree(s, from); };

export class A { // one tree per worktree, never absorbs
  trees = new Map();
  start(c) { if (!this.trees.has(c.wt)) this.trees.set(c.wt, treeOf(c.s.root, mergeBase(c.s.root) || head(c.s.root).oid)); return this.trees.get(c.wt); }
  view(c) { return { files: patch(c.s.root, [this.start(c), c.snap.tree], c.s.env), omitted: c.snap.omitted, tree: c.snap.tree }; }
  mark(c, v, files) { this.trees.set(c.wt, files ? advance(c.s, this.start(c), v.tree, files) : v.tree); }
}
export class B extends A { mark(c, v, files) { if (!files) this.trees.set(c.wt, v.tree); } }
export class C { // set of (path, blob) ever seen in this repository
  seen = new Set(); last = new Map(); started = new Set();
  start(c) { if (!this.started.has(c.wt)) { this.started.add(c.wt); if (this.seen.size === 0) for (const [p, b] of blobs(c.s, treeOf(c.s.root, mergeBase(c.s.root) || head(c.s.root).oid))) this.add(p, b); } }
  add(p, b) { this.seen.add(`${p}\0${b}`); this.last.set(p, b); }
  view(c) { this.start(c); const now = blobs(c.s, c.snap.tree), from = new Map(), to = new Map();
    for (const [p, b] of now) if (!this.seen.has(`${p}\0${b}`)) { to.set(p, b); const l = this.last.get(p); if (l && l !== "gone" && c.has(l)) from.set(p, l); }
    for (const [p, l] of this.last) if (!now.has(p) && l !== "gone" && !this.seen.has(`${p}\0gone`) && c.has(l)) from.set(p, l);
    return { files: from.size + to.size ? patch(c.s.root, [writeTree(c.s, from), writeTree(c.s, to)], c.s.env) : [], omitted: c.snap.omitted, tree: c.snap.tree, now }; }
  mark(c, v, files) { for (const f of files ?? v.files) for (const p of paths(f)) this.add(p, v.now.get(p) ?? "gone"); }
}
export class D { // a tree per worktree and branch, plus when each content was last seen anywhere
  trees = new Map(); last = new Map();
  key(p, b) { return createHash("sha256").update(`${p}\0${b ?? "gone"}`).digest("hex"); }
  id(c) { return `${c.wt}\0${head(c.s.root).ref}`; }
  start(c) { const id = this.id(c); let t = this.trees.get(id);
    if (!t) { t = this.trees.get(this.last.get(c.wt)) ?? treeOf(c.s.root, mergeBase(c.s.root) || head(c.s.root).oid); this.trees.set(id, t); }
    this.last.set(c.wt, id); return t; }
  view(c) { const from = this.start(c), files = patch(c.s.root, [from, c.snap.tree], c.s.env);
    if (files.length) { const a = blobs(c.s, from), b = blobs(c.s, c.snap.tree), u = upstream(c.s.root), up = u ? blobs(c.s, treeOf(c.s.root, u)) : new Map();
      const at = (p, x) => c.shared.get(this.key(p, x)) ?? 0;
      for (const f of files) { f.folded = f.status !== "D" && f.status !== "R" && at(f.path, b.get(f.path)) > at(f.path, a.get(f.path)); f.upstream = up.get(f.path) === b.get(f.path); } }
    return { files, omitted: c.snap.omitted, tree: c.snap.tree }; }
  mark(c, v, files) { const from = this.start(c), to = blobs(c.s, v.tree); this.trees.set(this.id(c), files ? advance(c.s, from, v.tree, files) : v.tree);
    for (const f of files ?? v.files) for (const p of paths(f)) c.shared.set(this.key(p, to.get(p)), c.now); }
}
// Controls.
export class H { view(c) { return { files: patch(c.s.root, [treeOf(c.s.root, head(c.s.root).oid), c.snap.tree], c.s.env), omitted: c.snap.omitted }; } mark() {} }
export class M { view(c) { return { files: patch(c.s.root, [treeOf(c.s.root, mergeBase(c.s.root) || head(c.s.root).oid), c.snap.tree], c.s.env), omitted: c.snap.omitted }; } mark() {} }
export class K extends M { // hides hunks of the branch diff whose changed lines were seen in that path
  seen = new Set();
  hunks(f) { const out = []; let run = []; const n = new Map(); const flush = () => { if (!run.length) return; const h = `${f.path}\0${run.filter((l) => l[0] !== " ").join("\n")}`; const i = (n.get(h) ?? 0) + 1; n.set(h, i); out.push({ key: `${h}\0${i}`, lines: run }); run = []; };
    let had = false; for (const l of f.lines) { if (l[0] === "@") { flush(); had = false; continue; } if (l[0] === " " && had) { run.push(l); flush(); run = [l]; had = false; } else { run.push(l); had ||= l[0] !== " "; } } if (run.some((l) => l[0] !== " ")) flush(); return out; }
  view(c) { const v = super.view(c); v.files = v.files.map((f) => ({ ...f, all: f, lines: this.hunks(f).filter((h) => !this.seen.has(h.key)).flatMap((h) => ["@", ...h.lines]) })).filter((f) => f.lines.length || (!f.all.lines.length && !this.seen.has(f.path))); return v; }
  mark(c, v, files) { for (const f of files ?? v.files) { this.seen.add(f.path); for (const h of this.hunks(f.all)) this.seen.add(h.key); } }
}

// Second design. S is a path -> "mode oid" list, so no tree object can disappear under it, and the start is declared
// once per person and repository (c.shared.get("start"), a commit id); no worktree or device declares its own.
const commitMap = (c, oid) => { try { return blobs(c.s, treeOf(c.s.root, oid)); } catch { return undefined; } };
const present = (c, oids) => { const got = git(c.s.root, ["cat-file", "--batch-check=%(objectname) %(objecttype)"], { env: c.s.env, input: oids.join("\n") + "\n" }); return new Set(got.split("\n").filter((l) => l && !l.endsWith("missing")).map((l) => l.split(" ")[0])); };
export function compare(c, from) { // complete difference between a list and the snapshot; a pruned base object means "show the whole file"
  const now = blobs(c.s, c.snap.tree), a = new Map(), b = new Map(), lost = [];
  for (const [p, v] of now) if (from.get(p) !== v) { b.set(p, v); if (from.has(p)) a.set(p, from.get(p)); } for (const [p, v] of from) if (!now.has(p)) a.set(p, v);
  if (!a.size && !b.size) return { files: [], now }; const have = present(c, [...a.values()].map((v) => v.split(" ")[1]).filter((o) => o)); const gone = [];
  for (const [p, v] of a) if (!v.startsWith("160000") && !have.has(v.split(" ")[1])) { a.delete(p); b.has(p) ? lost.push(p) : gone.push(p); }
  const files = patch(c.s.root, [writeTree(c.s, a), writeTree(c.s, b)], c.s.env); for (const f of files) f.lostBase = lost.includes(f.path); for (const p of gone) files.push({ path: p, oldPath: p, status: "D", lines: [], lostBase: true }); return { files, now }; }
export class A2 { // one list per worktree
  lists = new Map(); recent = new Map();
  id(c) { return c.wt; }
  start(c, id = this.id(c)) { if (!this.lists.has(id)) this.lists.set(id, this.recent.get(c.s.common) ?? commitMap(c, c.shared.get("start")) ?? new Map()); return this.lists.get(id); }
  view(c) { const { files, now } = compare(c, this.start(c)); return { files, now, omitted: c.snap.omitted, id: this.id(c) }; } // a mark belongs to the list the view was made from
  mark(c, v, files) { let s = v.now; if (files) { s = new Map(this.start(c, v.id)); for (const f of files) for (const p of paths(f)) v.now.has(p) ? s.set(p, v.now.get(p)) : s.delete(p); } this.lists.set(v.id, s); this.recent.set(c.s.common, s); }
}
export class B2 extends A2 { id(c) { return c.s.common; } mark(c, v, files) { if (!files) super.mark(c, v); } } // one bookmark per clone, all or nothing
export class E2 extends A2 { // A2 + contents seen anywhere, folded when seen later than the listed one
  key = D.prototype.key;
  view(c) { const from = this.start(c), v = super.view(c), at = (p, x) => c.shared.get(this.key(p, x)) ?? 0; const up = v.files.length && upstream(c.s.root) ? blobs(c.s, treeOf(c.s.root, upstream(c.s.root))) : new Map();
    for (const f of v.files) { f.folded = f.status !== "D" && f.status !== "R" && at(f.path, v.now.get(f.path)) > at(f.path, from.get(f.path)); f.upstream = up.get(f.path) === v.now.get(f.path); } return v; }
  mark(c, v, files) { super.mark(c, v, files); for (const f of files ?? v.files) for (const p of paths(f)) c.shared.set(this.key(p, v.now.get(p)), c.now); }
}
export class D2 extends E2 { id(c) { return `${c.wt}\0${head(c.s.root).ref}`; } } // + one list per branch

export class C2 extends C { start(c) { if (!this.started.has(1)) { this.started.add(1); for (const [p, b] of commitMap(c, c.shared.get("start")) ?? []) this.add(p, b); } } } // C with the declared start
// Deliberately broken copies of A2: the test must catch each of them.
export class BadClick extends A2 { mark(c, v, files) { super.mark(c, { ...v, now: blobs(c.s, capture(c.s).tree) }, files); } } // marks what is on disk at the click
export class BadStart extends A2 { start(c, id = this.id(c)) { if (!this.lists.has(id)) this.lists.set(id, commitMap(c, mergeBase(c.s.root) || head(c.s.root).oid) ?? new Map()); return this.lists.get(id); } } // every worktree declares its own start
export class BadAbsorb extends A2 { view(c) { const u = upstream(c.s.root); if (u) { const up = blobs(c.s, treeOf(c.s.root, u)), l = new Map(this.start(c)); for (const [p, b] of up) l.set(p, b); this.lists.set(this.id(c), l); } return super.view(c); } } // takes upstream as read
export class BadOmit extends A2 { view(c) { return { ...super.view(c), omitted: [] }; } } // does not mention what it cannot show
export class BadFold extends E2 { view(c) { const v = super.view(c); for (const f of v.files) f.folded = f.upstream; return v; } } // hides what equals upstream
