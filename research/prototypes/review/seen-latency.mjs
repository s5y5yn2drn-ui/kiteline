// Calls the prototype's SeenBaselines directly on any repository: node seen-latency.mjs <proto> <repo> <edits>
import { execFileSync } from "node:child_process";
import { appendFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os"; import { join } from "node:path";
const [proto, root, edits] = process.argv.slice(2);
const { SeenBaselines } = await import(join(proto, "packages/agent/dist/git/seen.js"));
const git = (...a) => execFileSync("git", ["-C", root, ...a], { encoding: "utf8", maxBuffer: 1 << 28 }).trim();
const repo = { id: "bench", rootPath: root, gitDir: git("rev-parse", "--absolute-git-dir"), commonDir: git("rev-parse", "--path-format=absolute", "--git-common-dir") };
const store = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), "seen-")); const seen = new SeenBaselines(store); const signal = new AbortController().signal;
const time = async (label, f) => { const t = performance.now(); const v = await f(); console.log(`${label}: ${Math.round(performance.now() - t)}ms`); return v; };
await time("first list", () => seen.files(repo, signal)); await time("list, unchanged", () => seen.files(repo, signal));
const files = git("ls-files", "*.c", "*.ts").split("\n").slice(0, Number(edits)); for (const f of files) appendFileSync(join(root, f), "// e\n");
const r = await time(`list after ${files.length} edits (${edits})`, () => seen.files(repo, signal)); console.log("  files", r.files.length);
await time("one diff", () => seen.diff(repo, files[0], signal)); await time("mark one", () => seen.mark(repo, r.current, [files[0]], signal)); await time("mark all", () => seen.mark(repo, r.current, undefined, signal));
console.log("  after mark all:", (await seen.files(repo, signal)).files.length); git("checkout", "-q", "--", "."); rmSync(store, { recursive: true });
