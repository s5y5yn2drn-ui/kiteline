import { execFileSync } from "node:child_process"; import { readFileSync } from "node:fs";
const state = JSON.parse(readFileSync(`/var/tmp/kiteline-lab/${process.argv[2]}/lab.json`, "utf8")); const d = state.devices[0]; const env = { ...process.env, ...d.env };
const cli = (...a) => execFileSync(process.execPath, [`${state.source}/packages/agent/dist/main.js`, ...a], { env, encoding: "utf8", maxBuffer: 1e9 });
const W = ["--workspace", d.workspace.id];
for (let k = 0; k < 3; k++) {
const id = JSON.parse(cli("terminal", "create", ...W, "--command", "seq 1 2000000; echo DONE; exec cat", "--json")).result.id;
let nums = []; for (let i = 0; i < 300; i++) { const r = JSON.parse(cli("terminal", "snapshot", "--session", id, ...W, "--tail", "9000", "--json")).result; const all = [...r.tail.lines, ...r.screen].map((l) => l.text); if (all.includes("DONE")) { nums = all.filter((l) => /^\d+$/.test(l)).map(Number); break; } await new Promise((r) => setTimeout(r, 200)); }
let breaks = 0; for (let i = 1; i < nums.length; i++) if (nums[i] !== nums[i - 1] + 1) breaks++;
console.log(process.argv[2], "lines", nums.length, nums[0], nums.at(-1), "breaks", breaks); cli("terminal", "end", "--session", id, ...W); }
