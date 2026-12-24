// Interactive trial: a real interactive Claude coordinator, a real worker, and a scripted human.
// node live.mjs --label L --prompt-file P [--bin DIR] [--answer-delay 30] [--timeout 600]
// The human only does what a person at a phone would: answers a worker's question, answers trust prompts, and,
// when everything is idle but the coordinator has not reported, types "how is it going?". Every act is counted.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync, rmSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";
import { parseArgs } from "node:util";

const { values: v } = parseArgs({ options: {
  label: { type: "string" }, "prompt-file": { type: "string" }, bin: { type: "string", default: "" }, timeout: { type: "string", default: "600" },
  "answer-delay": { type: "string", default: "30" }, answer: { type: "string", default: "2" }, model: { type: "string", default: "haiku" },
  "say-at": { type: "string", default: "" }, say: { type: "string", default: "" }, "say-to": { type: "string", default: "coordinator" }, env: { type: "string", multiple: true, default: [] },
  quietstop: { type: "string", default: "45" },
} });
const base = "/tmp/claude-0/s/719184418406/scratchpad/collab";
const W = /W1=(\S+)/.exec(readFileSync(join(base, "ws.sh"), "utf8"))[1];
const repo = join(base, "repos/tally-laptop");
const out = join(base, "runs", v.label);
const env = { ...process.env, PATH: `${base}/bin:${process.env.PATH}`, KITELINE_AGENT_HOME: "/var/tmp/kiteline-lab/collab/device1", KITELINE_AGENT_RUN_DIR: "/var/tmp/kiteline-lab/collab/r1" };
const ka = (...a) => { try { return JSON.parse(execFileSync("kiteline-agent", [...a, "--json"], { env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] })); } catch (e) { try { return JSON.parse(e.stdout); } catch { return { outcome: "failed", error: String(e.stderr) }; } } };
const git = (...a) => execFileSync("git", ["-C", repo, ...a], { encoding: "utf8" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true });
git("checkout", "-qf", "main"); git("reset", "-q", "--hard", git("rev-list", "--max-parents=0", "main").trim()); git("clean", "-qfdx");
mkdirSync(join(repo, ".claude"), { recursive: true });
writeFileSync(join(repo, ".claude/settings.local.json"), JSON.stringify({ permissions: { deny: ["SendMessage", "ListAgents", "PushNotification"] } }));
execFileSync("bash", ["-c", "grep -qx .claude .git/info/exclude || echo .claude >> .git/info/exclude"], { cwd: repo });
for (const l of git("worktree", "list", "--porcelain").split("\n\n").slice(1)) { const p = /worktree (.*)/.exec(l)?.[1]; if (p) git("worktree", "remove", "--force", p); }
const projects = join(homedir(), ".claude/projects", repo.replace(/[^A-Za-z0-9]/g, "-"));
const before = new Set(existsSync(projects) ? readdirSync(projects) : []);
const old = new Set(ka("terminal", "list").result.sessions.map((s) => s.id));
const t0 = Date.now();
const log = [];
const note = (kind, detail) => { const e = { t: +((Date.now() - t0) / 1000).toFixed(1), kind, ...detail }; log.push(e); console.log(JSON.stringify(e)); };
const cmd = `${v.bin ? `export PATH='${v.bin}':"$PATH"; ` : ""}${v.env.map((e) => `export '${e}'; `).join("")}claude --model ${v.model} --disallowedTools "SendMessage,ListAgents,PushNotification"`;
const C = ka("terminal", "create", "--workspace", W, "--name", "coordinator", "--command", cmd).result.id;
const root = (r) => (r?.programStatus ?? []).find((x) => x.id === "");
const snap = (id) => ka("terminal", "snapshot", "--workspace", W, "--session", id).result;
for (let i = 0; i < 40 && root(snap(C))?.state !== "idle"; i++) await sleep(500);
const send = (id, ...a) => ka("terminal", "send", "--workspace", W, "--session", id, ...a);
send(C, "--paste", readFileSync(v["prompt-file"], "utf8").trim(), "--enter");
note("human", { act: "prompt coordinator" });
let acts = 1, said = false, quietSince = 0, finished = false;
const state = new Map(), pending = new Map();
while (Date.now() - t0 < +v.timeout * 1000) {
  await sleep(1000);
  const sessions = ka("terminal", "list").result?.sessions.filter((s) => !old.has(s.id)) ?? [];
  for (const s of sessions) {
    const r = snap(s.id); const st = root(r); const key = `${st?.state ?? "none"}${st?.kind ? "/" + st.kind : ""}`;
    if (state.get(s.id) !== key) { state.set(s.id, key); note("state", { session: s.name, state: key, msg: st?.msg?.slice(0, 200) }); }
    if (st?.state === "blocked") {
      const since = pending.get(s.id) ?? (pending.set(s.id, Date.now()), Date.now());
      if (Date.now() - since > +v["answer-delay"] * 1000) {
        writeFileSync(join(out, `blocked-${s.name.replace(/\W/g, "_")}-${acts}.txt`), r.screen.map((l) => l.text).join("\n"));
        if (st.kind === "question") send(s.id, "--text", v.answer);
        else if (/trust/.test(st.msg ?? "")) { send(s.id, "--key", "Down"); send(s.id, "--key", "Enter"); }
        else send(s.id, "--key", "Enter");
        acts++; pending.delete(s.id); note("human", { act: `answer ${key} in ${s.name}` });
      }
    } else pending.delete(s.id);
  }
  if (v["say-at"] && !said) {
    const target = sessions.find((s) => (v["say-to"] === "coordinator" ? s.id === C : s.id !== C));
    if (target && Date.now() - t0 > +v["say-at"] * 1000 && state.get(target.id) === "working") { send(target.id, "--paste", v.say, "--enter"); said = true; acts++; note("human", { act: `say to ${target.name}: ${v.say}` }); }
  }
  const all = [...state].filter(([id]) => sessions.some((s) => s.id === id)).map(([, x]) => x);
  if (all.every((x) => x === "done" || x === "idle" || x === "none")) { quietSince ||= Date.now(); if (Date.now() - quietSince > +v.quietstop * 1000) { finished = true; break; } } else quietSince = 0;
}
note("end", { finished, acts });
for (const s of ka("terminal", "list").result.sessions.filter((s) => !old.has(s.id))) {
  writeFileSync(join(out, `final-${s.name.replace(/\W/g, "_")}.txt`), JSON.parse(JSON.stringify(ka("terminal", "snapshot", "--workspace", W, "--session", s.id, "--tail", "400").result.screen ?? [])).map((l) => l.text).join("\n"));
  ka("terminal", "end", "--workspace", W, "--session", s.id);
}
await sleep(1500);
const rows = [];
for (const f of existsSync(projects) ? readdirSync(projects) : []) {
  if (!f.endsWith(".jsonl") || before.has(f)) continue;
  const seen = new Map(); let calls = []; let first = "";
  for (const line of readFileSync(join(projects, f), "utf8").split("\n").filter(Boolean)) {
    const e = JSON.parse(line);
    if (e.type === "user" && !first && typeof e.message?.content === "string") first = e.message.content.slice(0, 60);
    if (e.type === "assistant" && e.message?.usage) { seen.set(e.message.id, e.message.usage); for (const c of e.message.content) if (c.type === "tool_use") calls.push(`${c.name}${c.input?.run_in_background ? "[bg]" : ""}: ${JSON.stringify(c.input).slice(0, 220)}`); }
  }
  const sum = (k) => [...seen.values()].reduce((a, u) => a + (u[k] ?? 0), 0);
  rows.push({ session: f.slice(0, 8), first, apiCalls: seen.size, ctx: sum("cache_read_input_tokens") + sum("cache_creation_input_tokens"), out: sum("output_tokens"), tools: calls.length });
  writeFileSync(join(out, `calls-${f.slice(0, 8)}.txt`), first + "\n" + calls.join("\n"));
}
let tests = ""; try { tests = execFileSync("npm", ["test"], { cwd: repo, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).match(/# (pass|fail) \d+/g)?.join(" "); } catch (e) { tests = "FAIL"; }
const summary = { label: v.label, seconds: log.at(-1).t - (finished ? +v.quietstop : 0), acts, finished, rows, tests, status: git("status", "--short").trim().split("\n") };
writeFileSync(join(out, "log.json"), JSON.stringify({ summary, log }, null, 1));
console.log(JSON.stringify(summary));
