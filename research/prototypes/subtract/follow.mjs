// Upgrade only the server. Do the devices follow by themselves, and does anything running notice?
import { spawn, spawnSync, execFileSync } from "node:child_process";
import { openSync, readFileSync, readdirSync, writeFileSync, readlinkSync, existsSync } from "node:fs";
const F = "/tmp/claude-0/s/719184418406/scratchpad/subtract/follow"; const [name, port, from, to] = process.argv.slice(2);
const root = `/var/tmp/kiteline-lab/${name}`; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const alive = (p) => { try { process.kill(p, 0); return true; } catch { return false; } };
const gone = async (p) => { while (alive(p)) await sleep(20); };
if (!existsSync(`${root}/lab.json`)) execFileSync(process.execPath, ["/home/user/kiteline/research/lab/lab.mjs", "up", "--name", name, "--port", port, "--devices", "2", "--repo", "/tmp/claude-0/s/719184418406/scratchpad/subtract/repo-b", "--source", `${F}/srv-${from}`], { stdio: "ignore" });
const s = JSON.parse(readFileSync(`${root}/lab.json`, "utf8"));
const save = () => writeFileSync(`${root}/lab.json`, JSON.stringify(s, null, 2));
const start = (file, args, env, log) => { const o = openSync(`${root}/${log}`, "a"); const c = spawn(file, args, { detached: true, stdio: ["ignore", o, o], env: { ...process.env, ...env } }); c.unref(); return c.pid; };
for (const [i, d] of s.devices.entries()) { process.kill(d.pid, "SIGTERM"); await gone(d.pid); d.pid = start(`${F}/pkg-${from}/runtime/bin/node`, [`${F}/pkg-${from}/agent/dist/main.js`, "run"], { ...d.env, LANG: "C.UTF-8" }, `agent${i + 1}.log`); } save();
await sleep(2500);
const cli = (d, v, ...a) => { const r = spawnSync(`${F}/pkg-${v}/runtime/bin/node`, [`${F}/pkg-${v}/agent/dist/main.js`, ...a], { env: { ...process.env, ...d.env }, encoding: "utf8" }); return (r.stdout + r.stderr).trim(); };
for (const d of s.devices) { const W = ["--workspace", d.workspace.id];
  d.counter = JSON.parse(cli(d, from, "terminal", "create", ...W, "--name", "counter", "--command", `bash -c 'i=0; while :; do i=$((i+1)); echo "tick $i"; echo $i > ${d.home}/tick; sleep 0.05; done'`, "--json")).result.id;
  d.vim = JSON.parse(cli(d, from, "terminal", "create", ...W, "--name", "vim", "--command", "vim -u NONE PLAN.md", "--json")).result.id; }
await sleep(1500);
const tick = () => s.devices.map((d) => Number(readFileSync(`${d.home}/tick`, "utf8")));
console.log("before", tick(), cli(s.devices[0], from, "terminal", "list", "--workspace", s.devices[0].workspace.id));
const before = tick(); const t0 = Date.now(); process.kill(s.serverPid, "SIGTERM"); await gone(s.serverPid); const down = Date.now() - t0;
s.serverPid = start(process.execPath, [`${F}/srv-${to}/packages/server/dist/main.js`], { KITELINE_DATA_DIR: `${root}/server`, KITELINE_LISTEN_ADDR: `127.0.0.1:${port}` }, "server.log"); s.version = to; save();
let cookie = ""; const call = async (m, p, b) => { const r = await fetch(`${s.origin}${p}?appVersion=${to}`, { method: m, headers: { origin: s.origin, cookie, ...(b ? { "content-type": "application/json" } : {}) }, body: b && JSON.stringify(b) }); if (!r.ok) throw new Error(r.status + (await r.text())); cookie = r.headers.getSetCookie()[0]?.split(";")[0] ?? cookie; return r.json(); };
for (let i = 0; i < 100; i++) { try { await call("POST", "/api/login", { password: s.password }); break; } catch (e) { if (i === 99) console.log(e.message); await sleep(100); } }
const up = Date.now() - t0; const online = {}; let seen = "";
for (let i = 0; i < 1200 && Object.keys(online).length < 2; i++) { const { devices } = await call("GET", "/api/devices"); const line = devices.map((d) => `${d.status}${d.release ? "(" + d.release.agentVersion + ")" : ""}`).join(" "); if (line !== seen) console.log(`+${Date.now() - t0}ms`, (seen = line)); for (const d of devices) if (d.status === "online" && !online[d.id]) online[d.id] = Date.now() - t0; await sleep(50); }
console.log({ serverStoppedMs: down, serverBackMs: up, deviceOnlineMs: Object.values(online) }); await sleep(1500);
for (const d of s.devices) { console.log("pid", d.pid, alive(d.pid) && readlinkSync(`/proc/${d.pid}/exe`).split("/device")[1]); console.log(cli(d, to, "terminal", "list", "--workspace", d.workspace.id)); const r = JSON.parse(cli(d, to, "terminal", "snapshot", "--session", d.counter, "--workspace", d.workspace.id, "--tail", "4000", "--json")).result; const n = [...r.tail.lines, ...r.screen].map((l) => l.text).filter((l) => l.startsWith("tick ")).map((l) => +l.slice(5)); let b = 0; for (let i = 1; i < n.length; i++) if (n[i] !== n[i - 1] + 1) b++; console.log("ticks", n[0], "..", n.at(-1), "breaks", b); console.log("vim:", JSON.parse(cli(d, to, "terminal", "snapshot", "--session", d.vim, "--workspace", d.workspace.id, "--json")).result.screen.slice(0, 2).map((l) => l.text).join(" | ")); }
