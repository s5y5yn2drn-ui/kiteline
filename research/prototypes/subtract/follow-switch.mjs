// Switch only the server of a running lab and watch the devices.
import { spawn } from "node:child_process"; import { openSync, readFileSync, writeFileSync } from "node:fs";
const F = "/tmp/claude-0/s/719184418406/scratchpad/subtract/follow"; const [name, to, secs = "30"] = process.argv.slice(2); const root = `/var/tmp/kiteline-lab/${name}`;
const s = JSON.parse(readFileSync(`${root}/lab.json`, "utf8")); const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); const alive = (p) => { try { process.kill(p, 0); return true; } catch { return false; } };
const tick = () => s.devices.map((d) => Number(readFileSync(`${d.home}/tick`, "utf8"))); const t0 = Date.now(), k0 = tick();
process.kill(s.serverPid, "SIGTERM"); while (alive(s.serverPid)) await sleep(20);
const o = openSync(`${root}/server.log`, "a"); const c = spawn(process.execPath, [`${F}/srv-${to}/packages/server/dist/main.js`], { detached: true, stdio: ["ignore", o, o], env: { ...process.env, KITELINE_DATA_DIR: `${root}/server`, KITELINE_LISTEN_ADDR: new URL(s.origin).host } }); c.unref(); s.serverPid = c.pid; s.version = to; writeFileSync(`${root}/lab.json`, JSON.stringify(s, null, 2));
let cookie = ""; const call = async (m, p, b) => { const r = await fetch(`${s.origin}${p}?appVersion=${to}`, { method: m, headers: { origin: s.origin, cookie, ...(b ? { "content-type": "application/json" } : {}) }, body: b && JSON.stringify(b) }); if (!r.ok) throw new Error(r.status); cookie = r.headers.getSetCookie()[0]?.split(";")[0] ?? cookie; return r.json(); };
for (let i = 0; i < 100; i++) { try { await call("POST", "/api/login", { password: s.password }); break; } catch { await sleep(100); } }
let seen = ""; while (Date.now() - t0 < Number(secs) * 1000) { const { devices } = await call("GET", "/api/devices"); const line = devices.map((d) => `${d.status}${d.release ? "(" + d.release.agentVersion + ")" : ""}`).join(" "); if (line !== seen) console.log(`+${Date.now() - t0}ms`, (seen = line)); if (devices.every((d) => d.status === "online")) break; await sleep(50); }
await sleep(500); console.log("ticks", k0, "->", tick(), "elapsed", Date.now() - t0, "agents alive", s.devices.map((d) => alive(d.pid)));
