// Shared primitives of all rules: run git, take a private snapshot, read a complete patch between two trees.
import { spawnSync } from "node:child_process"; import { existsSync, mkdirSync, rmSync, copyFileSync, statSync } from "node:fs"; import { join } from "node:path";
export const baseEnv = { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_SYSTEM: "/dev/null", GIT_CONFIG_COUNT: "2", GIT_CONFIG_KEY_0: "core.fsync", GIT_CONFIG_VALUE_0: "none", GIT_CONFIG_KEY_1: "gc.auto", GIT_CONFIG_VALUE_1: "0", GIT_TERMINAL_PROMPT: "0", GIT_EDITOR: "true", GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@example.invalid", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@example.invalid" };
export function git(cwd, args, { env, input, ok = [0] } = {}) {
  const r = spawnSync("git", args, { cwd, env: env ?? baseEnv, input, encoding: "utf8", maxBuffer: 1 << 28 });
  if (!ok.includes(r.status)) throw Object.assign(new Error(`git ${args.join(" ")}: ${r.stderr}`), { status: r.status });
  return r.stdout;
}
// Within one quiet check all rules read the same repository state, so identical reads are answered once.
let memo; export const quiet = (on) => { memo = on ? new Map() : undefined; };
const once = (key, f) => { if (!memo) return f(); if (!memo.has(key)) memo.set(key, f()); return memo.get(key); };
export const line = (s) => s.split("\n")[0].trim();
export const maxUntracked = 64 * 1024; // stands in for the 2 MiB limit of the prototype
export function store(dir, root) {
  mkdirSync(join(dir, "objects"), { recursive: true });
  const common = line(git(root, ["rev-parse", "--path-format=absolute", "--git-common-dir"])); const gitDir = line(git(root, ["rev-parse", "--absolute-git-dir"]));
  return { dir, root, gitDir, common, env: { ...baseEnv, GIT_INDEX_FILE: join(dir, "index"), GIT_OBJECT_DIRECTORY: join(dir, "objects"), GIT_ALTERNATE_OBJECT_DIRECTORIES: join(common, "objects") } };
}
// The snapshot starts from an empty private index, never a copy of the user's: that one can carry
// assume-unchanged and skip-worktree flags, which would hide edits. Returns what it could not include.
export function capture(s) {
  const lock = join(s.dir, "index.lock"); if (existsSync(lock)) rmSync(lock); const omitted = [];
  const others = git(s.root, ["ls-files", "-z", "--others", "--exclude-standard"], { env: s.env }).split("\0").filter(Boolean);
  const skip = others.filter((p) => { if (p.endsWith("/")) { omitted.push({ path: p, why: "nested repository" }); return true; } try { if (statSync(join(s.root, p)).size > maxUntracked) { omitted.push({ path: p, why: "too large" }); return true; } } catch {} return false; });
  git(s.root, ["-c", "core.looseCompression=1", "-c", "advice.addEmbeddedRepo=false", "add", "-A", "--", ":/", ...skip.map((p) => `:(top,exclude,literal)${p.replace(/\/$/, "")}`)], { env: s.env });
  return { tree: line(git(s.root, ["write-tree"], { env: s.env })), omitted };
}
export const emptyTree = "4b825dc642cb6eb9a060e54bf8d69288fbee4904";
export const head = (root) => once(`head ${root}`, () => readHead(root));
function readHead(root) { const ref = line(git(root, ["symbolic-ref", "-q", "HEAD"], { ok: [0, 1] })) || "HEAD"; const oid = line(git(root, ["rev-parse", "-q", "--verify", "HEAD"], { ok: [0, 1] })); return { ref, oid }; }
export const upstream = (root) => once(`up ${root}`, () => line(git(root, ["rev-parse", "-q", "--verify", "refs/remotes/origin/main"], { ok: [0, 1, 128] })));
export const mergeBase = (root) => once(`mb ${root}`, () => readBase(root));
function readBase(root) { const u = upstream(root), h = head(root).oid; return u && h ? line(git(root, ["merge-base", h, u], { ok: [0, 1] })) : ""; }
export const treeOf = (root, rev) => (rev ? once(`tree ${root} ${rev}`, () => line(git(root, ["rev-parse", `${rev}^{tree}`]))) : emptyTree);
export const blobs = (s, tree) => new Map(once(`blobs ${s.root} ${tree}`, () => readBlobs(s, tree)));
function readBlobs(s, tree) { const m = new Map(); for (const r of git(s.root, ["ls-tree", "-r", "-z", tree], { env: s.env }).split("\0")) if (r) { const [meta, p] = r.split("\t"); const [mode, , oid] = meta.split(" "); m.set(p, `${mode} ${oid}`); } return m; }
export function writeTree(s, map) { // tree from a path -> "mode oid" map
  const env = { ...s.env, GIT_INDEX_FILE: join(s.dir, "mark") }; rmSync(join(s.dir, "mark"), { force: true }); rmSync(join(s.dir, "mark.lock"), { force: true });
  git(s.root, ["update-index", "-z", "--index-info"], { env, input: [...map].map(([p, v]) => `${v}\t${p}\0`).join("") }); return line(git(s.root, ["write-tree"], { env }));
}
export const patch = (cwd, args, env) => (args.length === 2 && args[0] === args[1] ? [] : once(`patch ${cwd} ${args}`, () => readPatch(cwd, args, env)).map((f) => ({ ...f })));
function readPatch(cwd, args, env) { // -> [{path, oldPath, status, lines}]
  const text = git(cwd, ["-c", "core.quotepath=off", "diff", "--no-color", "--no-ext-diff", "--no-textconv", "--find-renames", "--full-index", ...args], { env }); const files = []; let f; let body = false;
  for (const l of text.split("\n")) {
    if (l.startsWith("diff --git ")) { const m = /^diff --git a\/(.*) b\/(.*)$/.exec(l); f = { path: m[2], oldPath: m[1], status: "M", lines: [] }; files.push(f); body = false; }
    else if (!f) continue; else if (l.startsWith("@@")) { body = true; f.lines.push(/\+1(,\d+)? @@/.test(l) ? "@1" : "@"); }
    else if (!body) { if (l.startsWith("new file")) f.status = "A"; else if (l.startsWith("deleted file")) f.status = "D"; else if (l.startsWith("rename from")) f.status = "R"; else if (l.startsWith("Binary files")) f.binary = true; else if (l.startsWith("old mode")) f.mode = true; }
    else if (/^[ +-]/.test(l)) f.lines.push(l);
  }
  return files;
}
