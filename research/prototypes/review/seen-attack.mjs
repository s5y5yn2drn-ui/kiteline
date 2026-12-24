// Tries to make unseen content disappear from the seen view: node seen-attack.mjs <proto> <emptyDir>
import { execFileSync } from "node:child_process"; import { writeFileSync, mkdirSync, rmSync } from "node:fs"; import { join } from "node:path";
const [proto, dir] = process.argv.slice(2); const { SeenBaselines } = await import(join(proto, "packages/agent/dist/git/seen.js"));
const env = { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@example.invalid", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@example.invalid" };
const signal = new AbortController().signal; let n = 0;
async function lab(name, run) {
  const base = join(dir, `s${n++}`); mkdirSync(base, { recursive: true }); const root = join(base, "me"); const other = join(base, "other"); const origin = join(base, "origin.git");
  const at = (cwd) => (...a) => execFileSync("git", ["-C", cwd, ...a], { env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  execFileSync("git", ["init", "-q", "--bare", "-b", "main", origin]); execFileSync("git", ["clone", "-q", origin, root], { stdio: "ignore" }); const git = at(root); git("checkout", "-q", "-B", "main");
  const put = (f, t, r = root) => writeFileSync(join(r, f), t); put("a.txt", "1\n2\n3\n4\n5\n6\n7\n8\n"); git("add", "."); git("commit", "-qm", "base"); git("push", "-q", "-u", "origin", "main");
  execFileSync("git", ["clone", "-q", origin, other], { stdio: "ignore" }); const them = at(other);
  function say(label, got, want) { console.log(`${got === want ? "ok  " : "HOLE"} ${name} / ${label}: ${got}${got === want ? "" : ` (expected ${want})`}`); } lab.say = say;
  lab.say = say;
  const repo = { id: `r${n}`, rootPath: root, gitDir: join(root, ".git"), commonDir: join(root, ".git") }; const seen = new SeenBaselines(join(base, "store"));
  const list = async () => (await seen.files(repo, signal)).files.map((f) => `${f.status} ${f.path}`).join(", ") || "(nothing)"; const markAll = async () => seen.mark(repo, (await seen.files(repo, signal)).current, undefined, signal);
  await seen.files(repo, signal); await markAll();
  try { await run({ git, them, put, list, markAll, other, root }); } catch (e) { console.log(`${name}: ERROR ${String(e.stderr || e.message).slice(0, 300)}`); }
}
const check = (l, g, w) => lab.say(l, g, w);
for (const [name, run] of Object.entries({
  "agent merges its own PR as a squash, then pulls main": async (x) => { x.git("checkout", "-qb", "feat"); x.put("new.txt", "never read\n"); x.git("add", "."); x.git("commit", "-qm", "w"); x.git("push", "-q", "origin", "feat"); const b = await x.list();
    x.them("fetch", "-q"); x.them("merge", "-q", "--squash", "origin/feat"); x.them("commit", "-qm", "squash"); x.them("push", "-q", "origin", "main"); x.git("checkout", "-q", "main"); x.git("pull", "-q"); return ["on feat", b, "A new.txt", "after pull on main", await x.list(), "A new.txt"]; },
  "agent commits on main, pushes, no pull": async (x) => { x.put("a.txt", "1\n2\nX\n4\n5\n6\n7\n8\n"); x.git("commit", "-qam", "w"); x.git("push", "-q"); return ["pushed", await x.list(), "M a.txt"]; },
  "agent commits, then pulls foreign work with rebase": async (x) => { x.put("mine.txt", "m\n"); x.git("add", "."); x.git("commit", "-qm", "w"); x.put("theirs.txt", "t\n", x.other); x.them("add", "."); x.them("commit", "-qm", "u"); x.them("push", "-q"); x.git("pull", "-q", "--rebase"); return ["only mine", await x.list(), "A mine.txt"]; },
  "same with a merge commit": async (x) => { x.put("mine.txt", "m\n"); x.git("add", "."); x.git("commit", "-qm", "w"); x.put("theirs.txt", "t\n", x.other); x.them("add", "."); x.them("commit", "-qm", "u"); x.them("push", "-q"); x.git("pull", "-q", "--no-rebase", "--no-edit"); return ["only mine", await x.list(), "A mine.txt"]; },
  "agent resets to an older commit": async (x) => { x.put("b.txt", "b\n"); x.git("add", "."); x.git("commit", "-qm", "w"); await x.markAll(); x.git("reset", "-q", "--hard", "HEAD~1"); return ["loss of read work is visible", await x.list(), "D b.txt"]; },
  "ignored and oversized files": async (x) => { x.put(".gitignore", "secret\n"); x.put("secret", "s\n"); x.put("big.bin", Buffer.alloc(3 << 20)); return ["big file is announced", await x.list(), "A .gitignore, A big.bin"]; },
  "second worktree on the same branch name after delete": async (x) => { x.git("checkout", "-qb", "t"); x.put("t.txt", "old\n"); x.git("add", "."); x.git("commit", "-qm", "w"); await x.markAll(); x.git("checkout", "-q", "main"); x.git("branch", "-qD", "t"); x.git("checkout", "-qb", "t"); x.put("t.txt", "old\n"); const same = await x.list(); x.put("t.txt", "new\n"); return ["identical content was already read", same, "(nothing)", "different content", await x.list(), "M t.txt"]; },
})) await lab(name, async (x) => { const r = await run(x); for (let i = 0; i < r.length; i += 3) check(r[i], r[i + 1], r[i + 2]); });
