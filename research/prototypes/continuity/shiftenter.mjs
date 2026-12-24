// node shiftenter.mjs LAB CMD OUT [HOME]: type "first", Shift+Enter, "second" in the web terminal
import { execSync } from "node:child_process"; import { readFileSync } from "node:fs"; import { open } from "/home/user/kiteline/research/lab/browser.mjs";
const [lab, cmd, out] = process.argv.slice(2); const st = JSON.parse(readFileSync(`/var/tmp/kiteline-lab/${lab}/lab.json`)), d = st.devices[0], env = { ...process.env, ...d.env };
const run = (a) => execSync(`node ${st.source}/packages/agent/dist/main.js terminal ${a} 2>/dev/null`, { env, encoding: "utf8" });
const sid = JSON.parse(run(`create --workspace ${d.workspace.id} --name keys --command '${cmd}' --json`)).result.id;
const { page, close } = await open(lab, {}); const dev = JSON.parse(readFileSync(d.home + "/connection.json")).deviceId;
await page.goto(`${st.origin}/devices/${dev}/workspaces/${d.workspace.id}/terminal?session=${sid}`); await page.waitForTimeout(9000);
await page.locator(".xterm-helper-textarea").first().focus(); await page.keyboard.type("first"); await page.keyboard.press("Shift+Enter"); await page.waitForTimeout(400); await page.keyboard.type("second"); await page.waitForTimeout(1800);
await page.screenshot({ path: out }); console.log(run(`snapshot --workspace ${d.workspace.id} --session ${sid}`).split("\n").filter(l => /first|second|esc to|Working|interrupt/.test(l)).join("\n"));
await close(); run(`end --workspace ${d.workspace.id} --session ${sid}`);
