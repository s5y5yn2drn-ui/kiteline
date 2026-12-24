// One orchestration trial: node run.mjs --label L --prompt-file P [--timeout 600]
// Runs a headless Claude orchestrator inside a real Kiteline terminal, then reports steps, tokens, cost
// for it and for every other claude session that appeared in the same repository.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";
import { parseArgs } from "node:util";

const { values: v } = parseArgs({
  options: {
    label: { type: "string" },
    "prompt-file": { type: "string" },
    timeout: { type: "string", default: "600" },
    model: { type: "string", default: "haiku" },
    repo: { type: "string", default: "tally-laptop" },
    allow: { type: "string", default: "" },
    append: { type: "string", default: "" },
    keep: { type: "boolean", default: false },
    bin: { type: "string", default: "" },
    env: { type: "string", multiple: true, default: [] },
  },
});
const base = "/tmp/claude-0/s/719184418406/scratchpad/collab";
const ws = Object.fromEntries([...readFileSync(join(base, "ws.sh"), "utf8").matchAll(/(W\d)=(\S+)/g)].map((m) => [m[1], m[2]]));
const W = ws.W1;
const repo = join(base, "repos", v.repo);
const out = join(base, "runs", v.label);
const env = {
  ...process.env,
  PATH: `${base}/bin:${process.env.PATH}`,
  KITELINE_AGENT_HOME: "/var/tmp/kiteline-lab/collab/device1",
  KITELINE_AGENT_RUN_DIR: "/var/tmp/kiteline-lab/collab/r1",
};
const ka = (...a) => {
  try {
    return execFileSync("kiteline-agent", a, { env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  } catch (e) {
    return e.stdout + e.stderr;
  }
};
const git = (...a) => execFileSync("git", ["-C", repo, ...a], { encoding: "utf8" });
const root = () => git("rev-list", "--max-parents=0", "main").trim().split("\n").at(-1);

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
git("checkout", "-qf", "main");
git("reset", "-q", "--hard", root());
git("clean", "-qfdx");
mkdirSync(join(repo, ".claude"), { recursive: true });
writeFileSync(join(repo, ".claude/settings.local.json"), JSON.stringify({ permissions: { deny: ["SendMessage", "ListAgents", "PushNotification"] } }));
execFileSync("bash", ["-c", "grep -qx .claude .git/info/exclude || echo .claude >> .git/info/exclude"], { cwd: repo });

const slug = repo.replace(/[^A-Za-z0-9]/g, "-");
const projects = join(homedir(), ".claude/projects", slug);
const before = new Set(existsSync(projects) ? readdirSync(projects) : []);
const sessionsBefore = new Set(JSON.parse(ka("terminal", "list", "--json")).result.sessions.map((s) => s.id));

const prompt = readFileSync(v["prompt-file"], "utf8");
writeFileSync(join(out, "prompt.txt"), prompt);
const allowed = [
  "Bash(kiteline-agent:*)", "Bash(kiteline:*)", "Bash(git:*)", "Bash(npm test:*)", "Bash(node:*)", "Bash(cat:*)", "Bash(ls:*)",
  "Bash(sleep:*)", "Bash(grep:*)", "Bash(head:*)", "Bash(tail:*)", "Bash(mkdir:*)", "Bash(pwd:*)", "Bash(echo:*)", "Bash(env:*)",
  "Read", "Write", "Edit", "Glob", "Grep", ...v.allow.split(",").filter(Boolean),
];
const q = (s) => `'${s.replaceAll("'", `'\\''`)}'`;
writeFileSync(
  join(out, "orch.sh"),
  `cd ${q(repo)}\n${v.bin ? `export PATH=${q(v.bin)}:$PATH\n` : ""}${v.env.map((e) => `export ${q(e)}\n`).join("")}claude -p --model ${v.model} --output-format stream-json --verbose --permission-mode acceptEdits --disallowedTools "SendMessage,ListAgents,PushNotification" --allowedTools ${allowed.map(q).join(" ")} ${v.append ? `--append-system-prompt ${q(v.append)}` : ""} < ${q(join(out, "prompt.txt"))} > ${q(join(out, "orch.jsonl"))} 2> ${q(join(out, "orch.err"))}\n`,
);
const t0 = Date.now();
const created = JSON.parse(
  ka("terminal", "create", "--workspace", W, "--name", `orch-${v.label}`, "--command", `bash ${join(out, "orch.sh")}`, "--wait", "--timeout-ms", String(+v.timeout * 1000), "--json").split("\n").find((l) => l.startsWith("{")),
);
const wall = (Date.now() - t0) / 1000;
const sessionsAfter = JSON.parse(ka("terminal", "list", "--json")).result.sessions.filter((s) => !sessionsBefore.has(s.id));

for (const s of sessionsAfter) {
  writeFileSync(join(out, `leftover-${s.id}.txt`), ka("terminal", "snapshot", "--workspace", W, "--session", s.id, "--tail", "200"));
  if (!v.keep) ka("terminal", "end", "--workspace", W, "--session", s.id);
}

const lines = readFileSync(join(out, "orch.jsonl"), "utf8").trim().split("\n").filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return {}; } });
const result = lines.findLast((l) => l.type === "result");
const tools = lines.filter((l) => l.type === "assistant").flatMap((l) => l.message.content.filter((c) => c.type === "tool_use"));
const errors = lines.filter((l) => l.type === "user" && Array.isArray(l.message.content)).flatMap((l) => l.message.content.filter((c) => c.type === "tool_result" && c.is_error));

function usageOf(file) {
  const seen = new Map();
  for (const line of readFileSync(file, "utf8").split("\n")) {
    if (!line) continue;
    const e = JSON.parse(line);
    if (e.type === "assistant" && e.message?.usage) seen.set(e.message.id, e.message);
  }
  const u = { model: undefined, calls: seen.size, in: 0, cacheRead: 0, cacheWrite: 0, out: 0 };
  for (const m of seen.values()) {
    u.model = m.model;
    u.in += m.usage.input_tokens; u.cacheRead += m.usage.cache_read_input_tokens; u.cacheWrite += m.usage.cache_creation_input_tokens; u.out += m.usage.output_tokens;
  }
  return u;
}
const others = [];
if (existsSync(projects)) {
  for (const f of readdirSync(projects)) {
    if (!f.endsWith(".jsonl") || before.has(f) || f.startsWith(result?.session_id ?? "x")) continue;
    others.push({ session: f.slice(0, 8), ...usageOf(join(projects, f)) });
  }
}
let tests = "";
try { tests = execFileSync("npm", ["test"], { cwd: repo, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).match(/# (pass|fail) \d+/g)?.join(" "); } catch (e) { tests = "FAIL " + (e.stdout.match(/# (pass|fail) \d+/g)?.join(" ") ?? ""); }
const summary = {
  label: v.label, wall: Math.round(wall), exit: created.result?.exitCode ?? created,
  turns: result?.num_turns, cost: +(result?.total_cost_usd ?? 0).toFixed(4),
  usage: result && { in: result.usage.input_tokens, cacheRead: result.usage.cache_read_input_tokens, cacheWrite: result.usage.cache_creation_input_tokens, out: result.usage.output_tokens },
  toolCalls: tools.length, toolErrors: errors.length, denials: result?.permission_denials?.length,
  workers: others, leftover: sessionsAfter.map((s) => s.name), tests, diff: git("diff", "--stat", root()).trim().split("\n").at(-1),
};
writeFileSync(join(out, "summary.json"), JSON.stringify(summary, null, 2));
writeFileSync(join(out, "trace.txt"), lines.flatMap((l) => {
  if (l.type === "assistant") return l.message.content.map((c) => c.type === "text" ? `TEXT ${c.text}` : c.type === "tool_use" ? `CALL ${c.name} ${JSON.stringify(c.input)}` : "");
  if (l.type === "user" && Array.isArray(l.message.content)) return l.message.content.map((c) => c.type === "tool_result" ? `RES${c.is_error ? "(ERR)" : ""} ${(typeof c.content === "string" ? c.content : JSON.stringify(c.content)).slice(0, 1500)}` : "");
  return [];
}).filter(Boolean).join("\n---\n"));
console.log(JSON.stringify(summary));
