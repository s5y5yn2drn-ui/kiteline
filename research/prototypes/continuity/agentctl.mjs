// node agentctl.mjs stop|kill9|start LAB DEV [SOURCE]
import { readFileSync, writeFileSync, openSync } from "node:fs";
import { spawn } from "node:child_process";
const [act, lab, dev, source] = process.argv.slice(2);
const f = `/var/tmp/kiteline-lab/${lab}/lab.json`, s = JSON.parse(readFileSync(f)), d = s.devices[dev];
const alive = () => { try { process.kill(d.pid, 0); return true; } catch { return false; } };
const t0 = Date.now();
if (act === "stop" || act === "kill9") {
  process.kill(d.pid, act === "stop" ? "SIGTERM" : "SIGKILL");
  while (alive() && !readFileSync(`/proc/${d.pid}/stat`, "utf8").includes(") Z ")) await new Promise(r => setTimeout(r, 10));
  console.log(`${act} ${Date.now() - t0}ms`);
} else {
  const out = openSync(`/var/tmp/kiteline-lab/${lab}/agent${+dev + 1}.log`, "a");
  const c = spawn(process.execPath, [`${source ?? s.source}/packages/agent/dist/main.js`, "run"], { detached: true, stdio: ["ignore", out, out], env: { ...process.env, ...d.env, ...(process.env.EXTRA?JSON.parse(process.env.EXTRA):{}) } });
  c.unref(); d.pid = c.pid; writeFileSync(f, JSON.stringify(s, null, 2)); console.log("started", c.pid);
}
