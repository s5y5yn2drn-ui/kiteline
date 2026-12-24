// node upgrade-test.mjs LAB NEWSOURCE : stop server, start new server, then replace agent
import { execFileSync, execSync, spawn } from "node:child_process";
import { readFileSync, writeFileSync, openSync } from "node:fs";
import { open } from "/home/user/kiteline/research/lab/browser.mjs";
const [lab, src] = process.argv.slice(2);
const B = "/tmp/claude-0/s/719184418406/scratchpad/continuity", F = `/var/tmp/kiteline-lab/${lab}/lab.json`;
const ids = Object.fromEntries(readFileSync(`${B}/ids-${lab}.env`, "utf8").trim().split(" ").map(x => x.split("=")));
let st = JSON.parse(readFileSync(F)); const d = st.devices[0], W = d.workspace.id, env = { ...process.env, ...d.env };
const cli = (S, ...a) => { try { return JSON.parse(execFileSync(process.execPath, [`${S}/packages/agent/dist/main.js`, "terminal", ...a, "--json"], { env, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] })).result; } catch (e) { return undefined; } };
const devId = JSON.parse(readFileSync(d.home + "/connection.json")).deviceId;
const { page, close } = await open(lab, {});
await page.goto(`${st.origin}/devices/${devId}/workspaces/${W}/terminal?session=${ids.C}`); await page.waitForTimeout(2500);
const T0 = Date.now(), at = () => Date.now() - T0;
process.kill(st.serverPid, "SIGTERM"); for (;;) { try { process.kill(st.serverPid, 0); await new Promise(r => setTimeout(r, 10)); } catch { break; } }
console.log(at(), "old server stopped");
const root = `/var/tmp/kiteline-lab/${lab}`, out = openSync(`${root}/server.log`, "a");
const sv = spawn(process.execPath, [`${src}/packages/server/dist/main.js`], { detached: true, stdio: ["ignore", out, out], env: { ...process.env, KITELINE_DATA_DIR: `${root}/server`, KITELINE_LISTEN_ADDR: st.origin.replace("http://", "") } }); sv.unref();
st.serverPid = sv.pid; st.source = src; st.version = "0.5.1"; writeFileSync(F, JSON.stringify(st, null, 2));
await page.waitForTimeout(6000); await page.screenshot({ path: `${B}/logs/${lab}-upg-1.png` });
console.log(at(), "page after server upgrade:", (await page.locator("body").innerText()).split("\n").filter(l => /版本|升级|刷新|暂停|离线/.test(l)).join(" | "));
await page.reload(); await page.waitForTimeout(3000); await page.screenshot({ path: `${B}/logs/${lab}-upg-2.png` });
console.log(at(), "after reload:", (await page.locator("body").innerText()).split("\n").filter(l => /版本|升级|刷新|暂停|离线/.test(l)).join(" | "));
const t1 = Date.now();
execSync(`node ${B}/bin/agentctl.mjs stop ${lab} 0`); execSync(`${B}/bin/clean-env.sh node ${B}/bin/agentctl.mjs start ${lab} 0 ${src}`);
for (let i = 0; i < 200; i++) { const l = cli(src, "list", "--workspace", W)?.sessions; if (l?.length && l.every(s => s.webStatus === "available")) { console.log("agent replaced, sessions available after", Date.now() - t1, "ms:", l.map(s => s.name).join(",")); break; } await new Promise(r => setTimeout(r, 50)); }
await page.waitForTimeout(4000); await page.screenshot({ path: `${B}/logs/${lab}-upg-3.png` });
const h = cli(src, "snapshot", "--workspace", W, "--session", ids.L, "--tail", "5000"); console.log("scrollback", h?.tail?.lines.length, "gap", h?.historyGap);
const ticks = readFileSync(`${B}/ticks-${lab}.log`, "utf8").trim().split("\n").map(l => +l.split(" ")[1]); let gaps = 0; for (let i = 1; i < ticks.length; i++) if (ticks[i] !== ticks[i - 1] + 1) gaps++; console.log("ticks gaps", gaps);
await close();
