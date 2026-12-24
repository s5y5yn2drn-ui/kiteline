// Freeze or kill the recorder while programs write; watch the programs from outside.
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync, readdirSync, rmSync, mkdtempSync } from "node:fs";
const [name, mode, seconds = "20"] = process.argv.slice(2);
const state = JSON.parse(readFileSync(`/var/tmp/kiteline-lab/${name}/lab.json`, "utf8"));
const d = state.devices[0]; const env = { ...process.env, ...d.env };
const cli = (...a) => { const r = spawnSync(process.execPath, [`${state.source}/packages/agent/dist/main.js`, ...a], { env, encoding: "utf8", timeout: 40000 }); return (r.stdout + r.stderr).trim(); };
const W = ["--workspace", d.workspace.id]; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const D = mkdtempSync("/tmp/kl-p8-");
const mk = (n, gap) => JSON.parse(cli("terminal", "create", ...W, "--name", n, "--command", `bash -c 'i=0; while :; do i=$((i+1)); echo "$i ${"x".repeat(200)}"; [ $((i%${gap ? 1 : 200})) = 0 ] && echo $i > ${D}/${n}; ${gap ? "sleep 0.2" : ":"}; done'`, "--json")).result.id;
const fast = mk("fast", 0), slow = mk("slow", 1);
const at = () => ["fast", "slow"].map((n) => { try { return Number(readFileSync(`${D}/${n}`, "utf8")); } catch { return 0; } });
const run = d.env.KITELINE_AGENT_RUN_DIR;
const recorder = () => readdirSync("/proc").filter((p) => /^\d+$/.test(p)).map(Number).find((p) => { try { const s = readFileSync(`/proc/${p}/stat`, "utf8").split(") ")[1].split(" "); return Number(s[1]) === d.pid && readFileSync(`/proc/${p}/cmdline`, "utf8").includes("terminal-recorder/"); } catch { return false; } });
const clients = () => readdirSync("/proc").filter((p) => { try { const c = readFileSync(`/proc/${p}/cmdline`, "utf8"); return c.includes(run) && c.includes("attach-session"); } catch { return false; } }).length;
await sleep(2000); const pid = recorder(); console.log(name, mode, "recorder", pid, "clients", clients());
const t0 = Date.now(); process.kill(pid, mode === "stop" ? "SIGSTOP" : "SIGKILL");
let prev = at(); for (let i = 0; i < Number(seconds) / 2; i++) { await sleep(2000); const now = at(); let st="gone"; try { st = readFileSync(`/proc/${pid}/stat`, "utf8").split(") ")[1][0]; } catch {} console.log(`+${Math.round((Date.now() - t0) / 1000)}s old=${st} now=${recorder()} lines/2s fast ${now[0] - prev[0]} slow ${now[1] - prev[1]} clients ${clients()}`); prev = now; }
if (mode === "stop") { const t = Date.now(); console.log("snapshot:", cli("terminal", "snapshot", "--session", slow, ...W).slice(0, 160).replaceAll("\n", " / "), Date.now() - t, "ms"); try { process.kill(pid, "SIGCONT"); } catch (e) { console.log("already gone"); } await sleep(2000); const a = at(); await sleep(2000); console.log("after resume", at().map((x, i) => x - a[i])); }
console.log(cli("terminal", "list", ...W).split("\n").filter((l) => l.includes(fast) || l.includes(slow)).join("\n"));
for (const id of [fast, slow]) console.log("end", cli("terminal", "end", "--session", id, ...W).slice(0, 120)); rmSync(D, { recursive: true, force: true });
