// node wheel-test.mjs LAB  : wheel before/after recorder crash+recover; prints screen effect
import { execFileSync, execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { open } from "/home/user/kiteline/research/lab/browser.mjs";
const [lab] = process.argv.slice(2);
const B = "/tmp/claude-0/s/719184418406/scratchpad/continuity";
const ids = Object.fromEntries(readFileSync(`${B}/ids-${lab}.env`, "utf8").trim().split(" ").map(x => x.split("=")));
const st = JSON.parse(readFileSync(`/var/tmp/kiteline-lab/${lab}/lab.json`)), d = st.devices[0], env = { ...process.env, ...d.env }, W = d.workspace.id;
const snap = (s) => { try { return JSON.parse(execFileSync(process.execPath, [`${st.source}/packages/agent/dist/main.js`, "terminal", "snapshot", "--workspace", W, "--session", s, "--json"], { env, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] })).result.screen.map(l => l.text).join("\n"); } catch (e) { return "ERR " + String(e.stdout).slice(0, 200); } };
const devId = JSON.parse(readFileSync(d.home + "/connection.json")).deviceId;
const { page, close } = await open(lab, {});
const go = async () => { await page.goto(`${st.origin}/devices/${devId}/workspaces/${W}/terminal?session=${ids.C}`); await page.waitForTimeout(3000); };
await go();
const wheel = async (label) => { const a = snap(ids.C); await page.mouse.move(650, 400); for (let i = 0; i < 5; i++) { await page.mouse.wheel(0, -300); await page.waitForTimeout(80); } await page.waitForTimeout(1200); const b = snap(ids.C); await page.screenshot({ path: `${B}/logs/${lab}-wheel-${label}.png` }); console.log(label, "changed:", a !== b, "| prompt line before:", a.split("\n").filter(l => l.startsWith("❯")).at(-1), "| after:", b.split("\n").filter(l => l.startsWith("❯")).at(-1), "| top:", b.split("\n").slice(0, 3).join(" / ").slice(0, 160)); for (let i = 0; i < 5; i++) { await page.mouse.wheel(0, 300); await page.waitForTimeout(50); } };
await wheel("before");
const rp = execSync(`pgrep -P ${d.pid} -f terminal-recorder`, { encoding: "utf8" }).trim(); process.kill(+rp, "SIGKILL");
await page.waitForTimeout(800); await page.screenshot({ path: `${B}/logs/${lab}-crash.png` });
const btn = page.getByRole("button", { name: "恢复终端" }).first(); console.log("needs manual recover button:", await btn.isVisible().catch(() => false));
if (await btn.isVisible().catch(() => false)) { const t = Date.now(); await btn.click(); await page.waitForTimeout(3000); }
await wheel("after");
await close();
