// A browser stays attached while a program floods; compare what it shows with tmux itself.
import { execFileSync } from "node:child_process";
import { open } from "/home/user/kiteline/research/lab/browser.mjs";
const [name, mobile, count = "3000000"] = process.argv.slice(2);
const { page, state, close } = await open(name, { mobile: mobile === "mobile", locale: "en-US" });
const d = state.devices[0]; const env = { ...process.env, ...d.env };
const cli = (...a) => execFileSync(process.execPath, [`${state.source}/packages/agent/dist/main.js`, ...a], { env, encoding: "utf8", maxBuffer: 1e8 });
const W = ["--workspace", d.workspace.id];
page.on("pageerror", (e) => console.log("PAGEERROR", e.message.slice(0, 200)));
const id = JSON.parse(cli("terminal", "create", ...W, "--name", "live", "--command", "PS1='$ ' bash --norc -i", "--json")).result.id;
const dev = JSON.parse(cli("targets", "--json")).result.devices[0].id;
await page.goto(`${state.origin}/devices/${dev}/workspaces/${d.workspace.id}/terminal?session=${id}`);
await page.waitForTimeout(2500);
let frames = 0, bytes = 0; const t0 = Date.now();
cli("terminal", "send", "--session", id, ...W, "--text", `S=$(date +%s%N); seq 1 ${count}; E=$(date +%s%N); echo took $(( (E-S)/1000000 )); for i in 1 2 3; do echo tick-$i; sleep 1; done`, "--enter");
const text = () => page.evaluate(() => document.querySelector(".xterm-rows, .xterm-accessibility-tree")?.textContent ?? document.body.innerText);
let seen; for (let i = 0; i < 200 && !seen; i++) { await page.waitForTimeout(200); if ((await text()).includes("tick-1")) seen = Date.now() - t0; }
await page.waitForTimeout(3500);
const shot = `/tmp/claude-0/s/719184418406/scratchpad/subtract/live-${name}-${mobile}.png`; await page.screenshot({ path: shot });
console.log(name, "tick-1 seen after ms", seen, "url", page.url().slice(-60)); console.log((/took \d+/.exec((await text())) ?? [])[0], (await text()).slice(-120));
await close(); cli("terminal", "end", "--session", id, ...W);
