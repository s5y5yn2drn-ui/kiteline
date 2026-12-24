// What does an open browser display do when the recorder dies or the agent restarts?
import { execFileSync, spawnSync } from "node:child_process"; import { readFileSync, readdirSync } from "node:fs";
import { open } from "/home/user/kiteline/research/lab/browser.mjs";
const [name, mobile, what] = process.argv.slice(2);
const { page, state, close } = await open(name, { mobile: mobile === "mobile", locale: "en-US" });
const d = state.devices[0]; const env = { ...process.env, ...d.env }; const W = ["--workspace", d.workspace.id];
const cli = (...a) => { const r = spawnSync(process.execPath, [`${state.source}/packages/agent/dist/main.js`, ...a], { env, encoding: "utf8" }); return (r.stdout + r.stderr).trim(); };
page.on("pageerror", (e) => console.log("PAGEERROR", e.message.slice(0, 200)));
const id = JSON.parse(cli("terminal", "create", ...W, "--name", "live", "--command", "bash -c 'for i in $(seq 200); do echo history $i; done; i=0; while :; do i=$((i+1)); echo tick $i; sleep 0.1; done'", "--json")).result.id;
const dev = JSON.parse(cli("targets", "--json")).result.devices[0].id;
await page.goto(`${state.origin}/devices/${dev}/workspaces/${d.workspace.id}/terminal?session=${id}`); await page.waitForTimeout(2500);
const see = () => page.evaluate(() => { const rows = [...document.querySelectorAll(".xterm-rows")].at(-1)?.textContent ?? ""; const t = [...rows.matchAll(/tick (\d+?)(?=tick|$|\s)/g)].map((m) => +m[1]); return { last: t.at(-1), notice: document.querySelector(".terminal-notice")?.innerText?.replace(/\s+/g, " ").slice(0, 120) }; });
console.log("start", await see());
const { pid } = JSON.parse(readFileSync(`/var/tmp/kiteline-lab/${name}/lab.json`, "utf8")).devices[0];
const recorder = readdirSync("/proc").filter((p) => /^\d+$/.test(p)).map(Number).find((p) => { try { return Number(readFileSync(`/proc/${p}/stat`, "utf8").split(") ")[1].split(" ")[1]) === pid && readFileSync(`/proc/${p}/cmdline`, "utf8").includes("terminal-recorder/"); } catch { return false; } });
const t0 = Date.now(); if (what === "recorder") process.kill(recorder, "SIGKILL"); else execFileSync("python3", ["/tmp/claude-0/s/719184418406/scratchpad/subtract/agent-restart.py", name], { stdio: "ignore" });
console.log("disruption took", Date.now() - t0); let before = ""; const end = Date.now() + 9000; let lastTick, movingAt;
while (Date.now() < end) { const s = await see(); const k = s.notice ?? ""; if (k !== before) { console.log(`+${Date.now() - t0}ms`, s.last, JSON.stringify(s.notice)); before = k; } if (lastTick !== undefined && s.last > lastTick && !movingAt) { movingAt = Date.now() - t0; console.log(`+${movingAt}ms display moving again at`, s.last); } lastTick = s.last; await page.waitForTimeout(100); }
console.log("final", await see()); await page.screenshot({ path: `/tmp/claude-0/s/719184418406/scratchpad/subtract/disrupt-${name}-${what}-${mobile}.png` });
await close(); console.log(cli("terminal", "end", "--session", id, ...W));
