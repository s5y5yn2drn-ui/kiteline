// open the session in a real browser so xterm.js is attached while probing
import { execSync } from "node:child_process"; import { readFileSync } from "node:fs"; import { open } from "/home/user/kiteline/research/lab/browser.mjs";
const [lab, out] = process.argv.slice(2), B = "/tmp/claude-0/s/719184418406/scratchpad/continuity"; const st = JSON.parse(readFileSync(`/var/tmp/kiteline-lab/${lab}/lab.json`)), d = st.devices[0], env = { ...process.env, ...d.env };
const cli = (a) => JSON.parse(execSync(`node ${st.source}/packages/agent/dist/main.js terminal ${a} --json 2>/dev/null`, { env, encoding: "utf8" })).result;
const sid = cli(`create --workspace ${d.workspace.id} --name probe --command 'sleep 5; python3 ${B}/bin/probe.py ${out}; sleep 2'`).id;
const { page, close } = await open(lab, {}); const dev = JSON.parse(readFileSync(d.home + "/connection.json")).deviceId;
await page.goto(`${st.origin}/devices/${dev}/workspaces/${d.workspace.id}/terminal?session=${sid}`); await page.waitForTimeout(15000); await close();
