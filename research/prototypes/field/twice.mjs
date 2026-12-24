// Phone wakes on a new network: old TCP flows are black-holed or reset, new ones work. How long until fresh terminal output?
import net from "node:net"; import { createRequire } from "node:module"; import fs from "node:fs";
const { chromium, devices } = createRequire("/opt/node22/lib/node_modules/")("playwright");
const cfg = JSON.parse(fs.readFileSync(process.argv[2], "utf8")); const runs = Number(process.argv[3] || 3);
const live = new Set(); const px = cfg.proxy;
net.createServer((c) => { const u = net.connect(cfg.port, "127.0.0.1"); const e = { c, u, dead: false }; live.add(e);
  c.on("data", (d) => { if (!e.dead) u.write(d); }); u.on("data", (d) => { if (!e.dead) c.write(d); });
  const end = () => { if (!e.dead) { c.destroy(); u.destroy(); live.delete(e); } }; c.on("close", end); u.on("close", end); c.on("error", () => {}); u.on("error", () => {}); }).listen(px, "127.0.0.1");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader", `--host-resolver-rules=MAP 127.0.0.1:${cfg.port} 127.0.0.1:${px}`] });
const ctx = await browser.newContext({ locale: "en-US", ...devices["Pixel 7"], ...(cfg.state ? { storageState: cfg.state } : {}) });
const page = await ctx.newPage(); let last = 0; const log = [];
await page.addInitScript(() => { let h = false; Object.defineProperty(document, "hidden", { get: () => h }); Object.defineProperty(document, "visibilityState", { get: () => (h ? "hidden" : "visible") }); window.__vis = (v) => { h = !v; document.dispatchEvent(new Event("visibilitychange", { bubbles: true })); if (v) { window.dispatchEvent(new Event("focus")); } else window.dispatchEvent(new Event("blur")); }; });
page.on("websocket", (w) => { log.push([Date.now(), "open", w.url().replace(/\?.*/, "").slice(-60)]); w.on("framereceived", (f) => { let s = typeof f.payload === "string" ? f.payload : f.payload.toString("latin1"); let m = s.match(/TS(\d{10})\.(\d{3})/g); if (!m) { const b = s.match(/[A-Za-z0-9+/=]{24,}/g); if (b) for (const x of b) { const t = Buffer.from(x, "base64").toString("latin1").match(/TS(\d{10})\.(\d{3})/g); if (t) m = t; } } if (m) last = Math.max(last, ...m.map((x) => Number(x.slice(2)))); }); });
await page.goto(cfg.url); if (cfg.password) { await page.locator('input[type="password"]').first().fill(cfg.password); await page.keyboard.press("Enter"); await sleep(3000); await page.goto(cfg.url); }
await sleep(7000); await page.screenshot({ path: `${cfg.name}-0.png` }); console.log(cfg.name, "live sockets", live.size, "last ts age", (Date.now() / 1000 - last).toFixed(2));
for (const W of [3000, 9000, 25000]) { await page.reload(); await sleep(7000);
  const cut = async () => { for (const e of live) { e.c.resetAndDestroy?.(); e.u.destroy(); } live.clear(); const t = Date.now(); while (last * 1000 < t + 200 && Date.now() - t < 40000) await sleep(25); return last * 1000 >= t + 200 ? Date.now() - t + " ms" : "not in 40 s"; };
  const a = await cut(); await sleep(W); const b = await cut(); await page.screenshot({ path: `${cfg.name}-twice-${W}.png` });
  console.log(cfg.name, "reset; wait", W, "ms; reset again:", a, "|", b, "|", (await page.locator("body").innerText()).replace(/\s+/g, " ").slice(0, 160)); }
await browser.close(); process.exit(0);
