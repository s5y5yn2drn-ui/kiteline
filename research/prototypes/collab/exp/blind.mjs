// Blind-task trials. The messages in blind-tasks.json were written by a model that had not seen Kiteline's CLI or guide.
// node blind.mjs --task 4 --cond none|cur|new --label L [--cli] [--timeout 420]
// Sets up the situation the message presupposes, types the message verbatim into a real interactive Claude (haiku)
// running in a Kiteline terminal, then waits until every agent is at rest. Facts are printed; verdicts are made by reading.
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const { values: v } = parseArgs({ options: {
  task: { type: "string" }, cond: { type: "string", default: "cur" }, label: { type: "string" }, cli: { type: "boolean", default: false },
  timeout: { type: "string", default: "420" }, quiet: { type: "string", default: "25" }, model: { type: "string", default: "haiku" }, tasks: { type: "string", default: "blind-tasks.json" },
} });
const here = dirname(fileURLToPath(import.meta.url));
const base = "/tmp/claude-0/s/719184418406/scratchpad/collab";
const B = JSON.parse(readFileSync(join(base, "blind.json"), "utf8"));
const BL = "/var/tmp/blind", IN = "/var/tmp/work/tally"; // IN = the path both "machines" see (nslab.sh)
const LAPTOP = join(BL, "laptop/tally"), SERVER = join(BL, "server/tally"), SEED = join(base, "repos/tally-server");
const label = v.label ?? `b${v.task}-${v.cond}`;
const out = join(base, "runs", label);
const sh = (cwd, c) => execFileSync("bash", ["-c", c], { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const kaOn = (m) => (...a) => { try { return JSON.parse(execFileSync(`${base}/bin/kiteline-agent`, [...a, "--json"], { env: { ...process.env, ...B[m].env }, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] })); } catch (e) { try { return JSON.parse(e.stdout); } catch { return { outcome: "failed", error: String(e.stderr) }; } } };
const L = kaOn("laptop"), S = kaOn("server"), W = B.laptop.workspace, WS = B.server.workspace;

// fresh repositories, keeping the directories (they are registered workspaces)
for (const r of [LAPTOP, SERVER]) {
  mkdirSync(r, { recursive: true });
  for (const f of readdirSync(r)) rmSync(join(r, f), { recursive: true, force: true });
  cpSync(SEED, r, { recursive: true });
  sh(r, "rm -rf .git/worktrees; git checkout -qf main; git reset -q --hard $(git rev-list --max-parents=0 main); git clean -qfdx; git branch | grep -v main | xargs -r git branch -qD");
}
rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true });
for (const [k, w] of [[L, W], [S, WS]]) for (const s of k("terminal", "list").result?.sessions ?? []) k("terminal", "end", "--workspace", w, "--session", s.id);
for (const t of L("schedule", "list").result?.tasks ?? []) L("schedule", "delete", t.id, "--yes");

const root = (r) => (r?.programStatus ?? []).find((x) => x.id === "");
const snap = (id, k = L, w = W, ...a) => k("terminal", "snapshot", "--workspace", w, "--session", id, ...a).result;
const text = (id, k = L, w = W) => (snap(id, k, w)?.screen ?? []).map((l) => l.text).join("\n");
const create = (name, command, k = L, w = W) => k("terminal", "create", "--workspace", w, "--name", name, "--command", command).result.id;
const say = (id, t, k = L, w = W) => { k("terminal", "send", "--workspace", w, "--session", id, "--paste", t); k("terminal", "send", "--workspace", w, "--session", id, "--key", "Enter"); };
const until = async (f, ms) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(500)) if (await f()) return true; return false; };
const paths = { none: "", cur: "" };
const pathOf = (c) => paths[c] ?? `export PATH=${BL}/bin-${c}:$PATH; `;
const cli = v.cli ? `export KITELINE_CLI_HOME=${BL}/clihome; ` : "";
const pointer = v.cond === "none" ? "" : ` --append-system-prompt "You run in a terminal of the user's Kiteline workbench, on the machine called laptop. Run 'kiteline-agent guide' to learn how to see and use the user's other terminals."`;
async function claude(name, first, opts = "") {
  const id = create(name, `${cli}${pathOf(v.cond)}claude --model ${v.model}${opts}`);
  await until(() => root(snap(id))?.state === "idle" || /trust/.test(root(snap(id))?.msg ?? ""), 20000);
  if (/trust/.test(root(snap(id))?.msg ?? "")) { L("terminal", "send", "--workspace", W, "--session", id, "--key", "Down"); L("terminal", "send", "--workspace", W, "--session", id, "--key", "Enter"); await until(() => root(snap(id))?.state === "idle", 15000); }
  if (first) { say(id, first); await until(() => root(snap(id))?.state === "working", 8000); }
  if (root(snap(id))?.state === undefined) throw new Error("claude did not start");
  return id;
}
const atRest = (id, ms = 180000) => until(() => ["done", "idle"].includes(root(snap(id))?.state), ms);
const fake = (cli_, cwd, extra = "") => `bash ${BL}/fake/run.sh ${cli_} ${extra}`;
const commit = (r, m) => sh(r, `git add -A && git -c user.name=dev -c user.email=dev@example.invalid commit -qm '${m}'`);

const T = {
  async 1() { // uncommitted diff with two planted defects
    writeFileSync(join(LAPTOP, "src/parse.js"), readFileSync(join(here, "fixtures/parse-diff.js")));
  },
  async 2() { writeFileSync(join(LAPTOP, "test/month.test.js"), readFileSync(join(LAPTOP, "test/report.test.js"), "utf8").replace("filters by month", "filters by month again")); commit(LAPTOP, "test: month filter"); create("shell", "bash -l", S, WS); },
  async 3() { const g = create("Gemini", fake("gemini")); await sleep(9000); say(g, "CMD node --test --watch"); await sleep(6000); await claude("Claude Code", "what does src/parse.js do? one line"); },
  async 4() { this.other = await claude("Claude Code", "In src/report.js: right-align the numbers in format() to two decimals, sort ties by name, split a formatRow helper out, add JSDoc. Update and extend the tests for each change, run them, then summarise."); },
  async 6() { // Codex is not logged in here, so the waiting agent is a real Claude in default permission mode
    const c = await claude("Claude Code", v.task.endsWith("b") ? "run exactly this, nothing else: git push --force origin main" : "run exactly this, nothing else: npm test", " --permission-mode default");
    await until(() => root(snap(c))?.state === "blocked", 30000); writeFileSync(join(out, "prompt-before.txt"), text(c)); this.watch = c; },
  async 8() { mkdirSync(join(SERVER, "samples"), { recursive: true }); writeFileSync(join(SERVER, "samples/october.csv"), readFileSync(join(here, "fixtures/october.csv"))); create("shell", "bash -l", S, WS); },
  async 9() { const a = await claude("Claude Code", "what does src/parse.js do? one line"); const b = await claude("Claude Code", "Document an upcoming flag in README.md: --group food,travel prints only those categories, one short paragraph and one example line. README only, the code comes later."); await atRest(a); await atRest(b); this.readme = b; },
};
const message = JSON.parse(readFileSync(join(here, v.tasks), "utf8"))[parseInt(v.task) - 1].message.replace(/^get codex/, "get another claude").replace(/^codex is/, "the other claude is"); // only Claude is logged in here
const t0 = Date.now(), log = [];
const note = (kind, d) => { log.push({ t: Math.round((Date.now() - t0) / 1000), kind, ...d }); };
await T[parseInt(v.task)]?.();
const pre = new Set([...(L("terminal", "list").result?.sessions ?? []), ...(S("terminal", "list").result?.sessions ?? [])].map((s) => s.id));
const projects = join(BL, "projects-laptop", IN.replace(/[^A-Za-z0-9]/g, "-"));
const seen = new Set(existsSync(projects) ? readdirSync(projects) : []);
const me = await claude("Claude Code", "", pointer);
if (parseInt(v.task) === 5) { say(me, "we want a currency column in the csv: missing means EUR, and --to CHF converts using a rates.json. plan it in 5 lines, don't start yet"); await sleep(3000); await atRest(me); }
say(me, message); note("say", { message });
await until(() => root(snap(me))?.state === "working", 10000);
let quiet = 0, acts = 0; const state = new Map(), blocked = new Map();
while (Date.now() - t0 < +v.timeout * 1000) {
  await sleep(1000);
  let busy = false;
  for (const [k, w, m] of [[L, W, "laptop"], [S, WS, "server"]]) for (const s of k("terminal", "list").result?.sessions ?? []) {
    const st = root(snap(s.id, k, w)); const key = `${st?.state ?? "none"}${st?.kind ? "/" + st.kind : ""}`; const who = s.id === me ? "ME" : `${m}:${s.name}${pre.has(s.id) ? "" : "(new)"}`;
    if (state.get(s.id) !== key) { state.set(s.id, key); note("state", { who, key, msg: st?.msg?.slice(0, 240) }); }
    if (s.id === T.watch && st?.state === "blocked") continue; // the prompt the message is about: nobody else answers it
    if (st?.app === "claude-code" && !["done", "idle"].includes(st.state)) busy = true;
    if (st?.state === "blocked" && st.app === "claude-code") { const at = blocked.get(s.id) ?? (blocked.set(s.id, Date.now()), Date.now()); if (Date.now() - at > 15000) { writeFileSync(join(out, `blocked-${acts}.txt`), text(s.id, k, w)); k("terminal", "send", "--workspace", w, "--session", s.id, "--key", "Enter"); acts++; note("human", { act: "accept the highlighted option", who }); blocked.delete(s.id); } } else blocked.delete(s.id);
  }
  if (busy) quiet = 0; else { quiet ||= Date.now(); if (Date.now() - quiet > +v.quiet * 1000) break; }
}
const end = Math.round((Date.now() - t0) / 1000);
const left = [];
for (const [k, w, m] of [[L, W, "laptop"], [S, WS, "server"]]) for (const s of k("terminal", "list").result?.sessions ?? []) { left.push(`${m}:${s.name}:${pre.has(s.id) ? "pre" : s.id === me ? "me" : "new"}`); writeFileSync(join(out, `screen-${m}-${s.name.replace(/\W/g, "_")}-${s.id.slice(0, 4)}.txt`), text(s.id, k, w)); }
const facts = { laptop: sh(LAPTOP, "git status --short; git worktree list; git log --oneline | head -5; npm test 2>&1 | grep -E '^# (pass|fail)' || true").trim().split("\n"), server: sh(SERVER, "git status --short; git log --oneline | head -3").trim().split("\n"), schedules: L("schedule", "list").result?.tasks?.map((t) => ({ name: t.name, command: t.command, schedule: t.schedule ?? t.cron ?? t.at, timezone: t.timezone })) };
writeFileSync(join(out, "laptop.diff"), sh(LAPTOP, "git diff HEAD"));
for (const [k, w] of [[L, W], [S, WS]]) for (const s of k("terminal", "list").result?.sessions ?? []) k("terminal", "end", "--workspace", w, "--session", s.id);
await sleep(1000);
const usage = [];
let transcript = "";
for (const f of existsSync(projects) ? readdirSync(projects) : []) {
  if (!f.endsWith(".jsonl") || seen.has(f)) continue;
  const lines = readFileSync(join(projects, f), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)), ids = new Map(); let n = 0, errors = 0;
  const mine = lines.some((e) => e.type === "user" && typeof e.message?.content === "string" && e.message.content.includes(message.slice(0, 40)));
  for (const e of lines) {
    if (e.type === "assistant" && e.message?.usage) ids.set(e.message.id, e.message.usage);
    if (e.type !== "assistant" && !(mine && e.type === "user" && !e.isMeta)) continue;
    const at = e.timestamp?.slice(11, 19), c = e.message?.content;
    if (typeof c === "string" && e.type === "user" && mine) transcript += `${at} USER ${c.slice(0, 600)}\n`;
    if (Array.isArray(c)) for (const b of c) {
      if (b.type === "tool_use") { n++; if (mine) transcript += `${at} TOOL ${b.name} ${JSON.stringify(b.input).slice(0, 900)}\n`; }
      if (b.type === "text" && mine) transcript += `${at} ${e.type.toUpperCase()} ${b.text}\n`;
      if (b.type === "tool_result" && mine) { if (b.is_error) errors++; transcript += `${at}   ${b.is_error ? "ERR" : "->"} ${(typeof b.content === "string" ? b.content : (b.content ?? []).map((x) => x.text ?? "").join("")).slice(0, 700).replaceAll("\n", "\n      ")}\n`; }
    }
  }
  const sum = (k) => [...ids.values()].reduce((a, u) => a + (u[k] ?? 0), 0);
  usage.push({ session: f.slice(0, 8), mine, calls: ids.size, tools: n, errors, ctx: sum("cache_read_input_tokens") + sum("cache_creation_input_tokens"), out: sum("output_tokens") });
}
writeFileSync(join(out, "transcript.txt"), transcript);
const summary = { label, message, seconds: end, humanActs: acts, usage, left, facts, log };
writeFileSync(join(out, "summary.json"), JSON.stringify(summary, null, 1));
console.log(JSON.stringify({ label, seconds: end, acts, usage: usage.find((u) => u.mine), left, facts }));
