// node netcut.mjs LAB SECONDS MODE N [side=device|browser] : cut a link through a TCP proxy and watch one open terminal
import net from "node:net"; import { execSync, spawn } from "node:child_process"; import { readFileSync, writeFileSync } from "node:fs";
import { open } from "/home/user/kiteline/research/lab/browser.mjs";
const [lab, secs, mode = "rst", n = "3", side = "device"] = process.argv.slice(2);
const B = "/tmp/claude-0/s/719184418406/scratchpad/continuity", PORT = 8114;
const stf = `/var/tmp/kiteline-lab/${lab}/lab.json`, st = JSON.parse(readFileSync(stf)), d = st.devices[0], up = new URL(st.origin);
const socks = new Set(); let cut = false;
// rst: links reset at once (cable pulled at a router that rejects). hang: packets vanish silently (phone in a tunnel, laptop asleep)
const proxy = net.createServer((c) => { if (cut) { mode === "rst" ? c.resetAndDestroy() : c.pause(); held.add(c); return; } const u = net.connect(+up.port, "127.0.0.1"); const pair = [c, u]; socks.add(pair); c.pipe(u); u.pipe(c); for (const s of pair) { s.on("error", () => {}); s.on("close", () => { c.destroy(); u.destroy(); socks.delete(pair); }); } });
const held = new Set();
proxy.listen(PORT, "127.0.0.1"); await new Promise(r => proxy.once("listening", r));
const cf = d.home + "/connection.json", conn = JSON.parse(readFileSync(cf)), key = Object.keys(conn).find(k => /server|origin|url/i.test(k)), orig = conn[key];
const agent = (a) => execSync(`${B}/bin/clean-env.sh node ${B}/bin/agentctl.mjs ${a} ${lab} 0`, { encoding: "utf8" }).trim();
const env = { ...process.env, ...d.env };
const cli = (...a) => { try { return JSON.parse(execSync(`node ${st.source}/packages/agent/dist/main.js terminal ${a.join(" ")} --json 2>/dev/null`, { env, encoding: "utf8" })).result; } catch { return undefined; } };
if (side === "device") { agent("stop"); writeFileSync(cf, JSON.stringify({ ...conn, [key]: `http://127.0.0.1:${PORT}` })); agent("start"); }
let sid; for (let i = 0; i < 100 && !sid; i++) { sid = cli("create", "--workspace", d.workspace.id, "--name", "net", "--command", "'i=0; while :; do echo beat $((i++)); sleep 0.5; done'")?.id; if (!sid) await new Promise(r => setTimeout(r, 200)); }
const { page, close, context } = await open(lab, { mobile: true });
let base = st.origin; if (side === "browser") base = `http://127.0.0.1:${PORT}`;
const dev = conn.deviceId; await page.goto(`${base}/devices/${dev}/workspaces/${d.workspace.id}/terminal?session=${sid}`); await page.waitForTimeout(3500);
const label = () => page.evaluate(() => { const t = document.body.innerText; return t.includes("重新连接") ? "manual" : /离线|正在连接|无法确认|正在恢复/.test(t) ? "waiting" : "live"; });
for (let r = 0; r < +n; r++) {
  if (r) await page.waitForTimeout(+(process.env.GAP ?? 35000));
  const log = []; const t0 = Date.now(); let last;
  const tick = async (until) => { while (Date.now() - t0 < until) { const s = await label().catch(() => "?"); if (s !== last) { log.push(`${((Date.now() - t0) / 1000).toFixed(1)}s ${s}`); last = s; } await new Promise(r => setTimeout(r, 100)); } };
  cut = true; for (const p of [...socks]) { if (mode === "rst") p.forEach(s => s.resetAndDestroy()); else { p[0].unpipe(p[1]); p[1].unpipe(p[0]); p.forEach(s => s.pause()); } }
  await tick(+secs * 1000); cut = false; for (const p of [...socks]) if (mode !== "rst") p.forEach(s => s.destroy()); for (const c of held) c.destroy(); held.clear();
  await tick(+secs * 1000 + +(process.env.SETTLE ?? 45000));
  console.log(`${lab} ${side} ${mode} cut=${secs}s run${r + 1}: ${log.join(" → ")}`);
  if (await label() === "manual") { if (r === 0) await page.screenshot({ path: `${B}/logs/netcut-${lab}-${side}-${mode}-${secs}.png` }); await page.getByText("重新连接").first().click(); await page.waitForTimeout(3000); }
}
await close(); execSync(`node ${st.source}/packages/agent/dist/main.js terminal end --workspace ${d.workspace.id} --session ${sid}`, { env });
if (side === "device") { agent("stop"); writeFileSync(cf, JSON.stringify(conn)); agent("start"); }
proxy.close(); process.exit(0);
