// Stop and restart an agent (what every upgrade does) while a real Claude Code waits for permission.
// Usage: node restart.mjs <lab-name>   (run with CLAUDE_CONFIG_DIR pointing at a throwaway config)
import { spawn, execFileSync } from "node:child_process";
import { openSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const root = join("/var/tmp/kiteline-lab", process.argv[2]);
const state = JSON.parse(readFileSync(join(root, "lab.json"), "utf8"));
const device = state.devices[0];
const agent = join(state.source, "packages/agent/dist/main.js");
const env = { ...process.env, ...device.env };
const cli = (...args) => {
  try {
    return execFileSync(process.execPath, [agent, ...args], { env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  } catch (error) {
    return `exit ${error.status}: ${error.stderr || error.stdout}`;
  }
};
const workspace = device.workspace.id;
const snapshot = (id) => cli("terminal", "snapshot", "--session", id, "--workspace", workspace, "--tail", "50", "--json");
const parse = (text) => { try { const v = JSON.parse(text); return v.result ?? v; } catch { return text; } };

const created = parse(cli("terminal", "create", "--workspace", workspace, "--name", "claude", "--command", "claude --model haiku --disallowedTools SendMessage,ListAgents", "--json"));
const id = created.id ?? created.session?.id ?? created.sessionId;
console.log("created", id, JSON.stringify(created).slice(0, 200));
const text = (value) => (value?.screen ?? value?.snapshot?.screen ?? []).map((line) => line.text).join("\n");
for (let i = 0; i < 40 && !/❯/.test(text(parse(snapshot(id)))); i++) await delay(500);
console.log(cli("terminal", "send", "--session", id, "--workspace", workspace, "--text", "Create restart.txt containing the word hi, then stop.", "--enter").slice(0, 200));
for (let i = 0; i < 80 && !/Do you want/.test(text(parse(snapshot(id)))); i++) await delay(500);
const before = parse(snapshot(id));
console.log("--- before stop\n" + text(before).trim().split("\n").slice(-12).join("\n"));
console.log("programStatus", JSON.stringify(before.programStatus ?? before.snapshot?.programStatus));

const t0 = Date.now();
process.kill(device.pid, "SIGTERM");
while (true) { try { process.kill(device.pid, 0); await delay(20); } catch { break; } }
const t1 = Date.now();
const out = openSync(join(root, "agent1.log"), "a");
const child = spawn(process.execPath, [agent, "run"], { detached: true, stdio: ["ignore", out, out], env });
child.unref();
device.pid = child.pid;
writeFileSync(join(root, "lab.json"), JSON.stringify(state, null, 2));
let after;
for (let i = 0; i < 100; i++) { after = parse(snapshot(id)); if (typeof after !== "string") break; await delay(100); }
console.log(`stop ${t1 - t0} ms, back after ${Date.now() - t1} ms`);
if (typeof after === "string") {
  console.log("--- after restart: LOST:", after.trim().slice(0, 300));
  console.log(cli("terminal", "list", "--workspace", workspace).trim());
} else {
  console.log("--- after restart\n" + text(after).trim().split("\n").slice(-12).join("\n"));
  const a = text(before).split("\n"), b = text(after).split("\n");
  const differing = a.map((line, i) => [i, line, b[i]]).filter(([, x, y]) => x?.trimEnd() !== y?.trimEnd());
  console.log(`rows ${a.length}/${b.length}, differing rows: ${differing.length}`);
  for (const [i, x, y] of differing.slice(0, 6)) console.log(`  ${i} before |${x}|\n  ${i} after  |${y}|`);
  console.log("programStatus", JSON.stringify(after.programStatus ?? after.snapshot?.programStatus));
  console.log(cli("terminal", "send", "--session", id, "--workspace", workspace, "--key", "Enter").slice(0, 160));
  await delay(6000);
  console.log("--- answered after restart\n" + text(parse(snapshot(id))).trim().split("\n").slice(-14).join("\n"));
  console.log(cli("terminal", "end", "--session", id, "--workspace", workspace).trim());
}
