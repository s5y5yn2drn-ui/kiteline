// node agentdeath.mjs LAB HOW WAITMS N : agent dies and returns, is the open terminal live again without a click?
import { execSync } from "node:child_process"; import { readFileSync } from "node:fs"; import { open } from "/home/user/kiteline/research/lab/browser.mjs";
const [lab, how, wait, n] = process.argv.slice(2); const B = "/tmp/claude-0/s/719184418406/scratchpad/continuity";
const st = JSON.parse(readFileSync(`/var/tmp/kiteline-lab/${lab}/lab.json`)), d = st.devices[0], env = { ...process.env, ...d.env };
const cli = (a) => { try { return JSON.parse(execSync(`node ${st.source}/packages/agent/dist/main.js terminal ${a} --json 2>/dev/null`, { env, encoding: "utf8" })).result; } catch { return undefined; } };
const agent = (a) => execSync(`${B}/bin/clean-env.sh node ${B}/bin/agentctl.mjs ${a} ${lab} 0`, { encoding: "utf8" }).trim();
const sid = cli(`create --workspace ${d.workspace.id} --name beat --command 'i=0; while :; do echo beat $((i++)); sleep 0.5; done'`).id;
const { page, close } = await open(lab, { mobile: true }); const dev = JSON.parse(readFileSync(d.home + "/connection.json")).deviceId;
await page.goto(`${st.origin}/devices/${dev}/workspaces/${d.workspace.id}/terminal?session=${sid}`); await page.waitForTimeout(3500);
const label = () => page.evaluate(() => { const t = document.body.innerText; return t.includes("重新连接") ? "manual" : /离线|正在连接|无法确认|正在恢复/.test(t) ? "waiting" : "live"; });
let manual = 0;
for (let r = 0; r < +n; r++) {
  if (r) await page.waitForTimeout(+(process.env.GAP ?? 0)); const log = [], t0 = Date.now(); let last; const tick = async (ms) => { const e = Date.now() + ms; while (Date.now() < e) { const s = await label(); if (s !== last) { log.push(`${((Date.now() - t0) / 1000).toFixed(2)}s ${s}`); last = s; } await new Promise(r => setTimeout(r, 25)); } };
  agent(how); await tick(+wait); agent("start"); await tick(9000); const end = await label(); if (end === "manual") { manual++; await page.getByText("重新连接").first().click(); await page.waitForTimeout(2500); }
  console.log(`${how} wait=${wait} run${r + 1}: ${log.join(" → ")}`);
}
console.log(`== ${lab} ${how}: needs a click ${manual}/${n}`); cli(`end --workspace ${d.workspace.id} --session ${sid}`); await close(); process.exit(0);
