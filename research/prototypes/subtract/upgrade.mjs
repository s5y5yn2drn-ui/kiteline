// Replace the program's tmux while terminals run, restart the agent, and use both generations.
import { spawn, execFileSync } from "node:child_process";
import { copyFileSync, existsSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
const [name, newTmux] = process.argv.slice(2);
const file = `/var/tmp/kiteline-lab/${name}/lab.json`;
const state = JSON.parse(readFileSync(file, "utf8"));
const d = state.devices[0];
const main = `${state.source}/packages/agent/dist/main.js`;
const env = { ...process.env, ...d.env };
const cli = (...a) => { try { return execFileSync(process.execPath, [main, ...a], { env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }); } catch (e) { return "ERR " + (e.stderr || e.stdout).slice(0, 300); } };
const W = ["--workspace", d.workspace.id];
const create = (n, c) => JSON.parse(cli("terminal", "create", ...W, "--name", n, "--command", c, "--json")).result.id;
const screen = (id) => { const r = cli("terminal", "snapshot", "--session", id, ...W, "--json"); return r.startsWith("ERR") ? r : JSON.parse(r).result.screen.map((l) => l.text).filter(Boolean).join(" / ").slice(0, 160); };
const old = create("old", "PS1='$ ' bash --norc -i");
cli("terminal", "send", "--session", old, ...W, "--text", "echo before-upgrade; tmux_v=1", "--enter");
await new Promise((r) => setTimeout(r, 500));
console.log("before:", screen(old));
process.kill(d.pid, "SIGTERM");
for (let i = 0; i < 200; i++) { try { process.kill(d.pid, 0); } catch { break; } await new Promise((r) => setTimeout(r, 50)); }
const bin = `${state.source}/dist/native/bin/tmux`;
if (!existsSync(bin + ".orig")) copyFileSync(bin, bin + ".orig");
if (newTmux) { copyFileSync(newTmux, bin + ".new"); execFileSync("chmod", ["755", bin + ".new"]); renameSync(bin + ".new", bin); }
const child = spawn(process.execPath, [main, "run"], { env, detached: true, stdio: ["ignore", "ignore", "ignore"] });
child.unref(); d.pid = child.pid; writeFileSync(file, JSON.stringify(state, null, 2));
await new Promise((r) => setTimeout(r, 2500));
console.log(cli("terminal", "list", ...W).trim());
cli("terminal", "send", "--session", old, ...W, "--text", "echo after-upgrade; exec vim -u NONE /etc/hostname", "--enter");
await new Promise((r) => setTimeout(r, 1500));
console.log("old:", screen(old));
const fresh = create("fresh", "PS1='$ ' bash --norc -i");
cli("terminal", "send", "--session", fresh, ...W, "--text", "echo fresh", "--enter");
await new Promise((r) => setTimeout(r, 700));
console.log("fresh:", screen(fresh));
for (const id of [old, fresh]) {
  const s = `${d.env.KITELINE_AGENT_RUN_DIR}/${id}`;
  console.log(id, "server", execFileSync(`${s}/tmux`, ["-S", `${s}/tmux.sock`, "display-message", "-p", "#{version}"], { encoding: "utf8" }).trim());
  console.log(cli("terminal", "end", "--session", id, ...W).trim());
}
