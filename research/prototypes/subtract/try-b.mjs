import { open } from "/home/user/kiteline/research/lab/browser.mjs";
const [name, mobile] = [process.argv[2], process.argv[3]==="mobile"];
const { page, state, close } = await open(name, { mobile, locale: "en-US" });
page.on("pageerror", (e) => console.log("PAGEERROR", e.message.slice(0,300)));
page.on("console", (m) => m.type()==="error" && console.log("CONSOLE", m.text().slice(0,200)));
const d = state.devices[0]; const w = d.workspace.id; const dev = process.env.DEV; console.log(page.url());
await page.goto(`${state.origin}/devices/${dev}/workspaces/${w}/files?file=PLAN.md`);
await page.waitForTimeout(2500);
await page.screenshot({ path: `/tmp/claude-0/s/719184418406/scratchpad/subtract/shot-${name}-${mobile?"m":"d"}-1.png` });
if (process.argv[4]==="edit") {
  const t=Date.now();
  await page.getByRole("button",{name:"Edit in terminal"}).click();
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `/tmp/claude-0/s/719184418406/scratchpad/subtract/shot-${name}-${mobile?"m":"d"}-2.png` });
}
await close();
