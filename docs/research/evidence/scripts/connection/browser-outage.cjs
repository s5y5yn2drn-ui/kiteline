// 用途：用无头 Chromium 登录工作台，然后冻结 server（SIGSTOP/SIGCONT）、让浏览器上下文离线，
//       或结束并重启 server，记录页面何时察觉、何时恢复，以及页面上的设备状态文字。
// 前置：stack/boot.sh 已启动一套基线；本机装有 playwright 和 Chromium。
//       登录口令从 <状态目录>/password 读取；kill 模式要用 RESTART_CMD 给出重启命令，
//       例如 RESTART_CMD="bash restart-server.sh <状态目录>"。设 SHOW=1 时在第 5 秒
//       派发 visibilitychange 和 pageshow。
// 运行：node browser-outage.cjs <origin> <状态目录> <stop|offline|kill> [中断毫秒=20000] [之后观察毫秒=30000]
const { chromium } = require("playwright");
const { readFileSync } = require("node:fs");

(async () => {
  const [origin, state, mode] = process.argv.slice(2);
  const pid = Number(readFileSync(`${state}/server.pid`, "utf8"));
  const password = readFileSync(`${state}/password`, "utf8").trim();
  const outageMs = Number(process.argv[5] ?? 20000),
    afterMs = Number(process.argv[6] ?? 30000);
  const browser = await chromium.launch();
  const context = await browser.newContext();
  const page = await context.newPage();
  let t0 = 0;
  const now = () => (t0 ? ((Date.now() - t0) / 1000).toFixed(2) : "pre").padStart(7);
  const log = (...a) => console.log(now(), ...a);
  page.on("websocket", (ws) => {
    if (!ws.url().includes("/api/events")) return;
    log("ws created", ws.url().replace(origin, ""));
    let frames = 0;
    ws.on("framereceived", (f) => {
      if (t0 && frames++ < 3) log("ws frame", String(f.payload).slice(0, 40));
    });
    ws.on("framesent", (f) => {
      if (t0) log("ws sent", String(f.payload).slice(0, 40));
    });
    ws.on("socketerror", (e) => log("ws error", e));
    ws.on("close", () => log("ws close"));
  });
  const path = (r) => r.url().replace(origin, "").split("?")[0];
  page.on("request", (r) => {
    if (t0 && r.url().includes("/api/")) log("req", r.method(), path(r));
  });
  page.on("requestfailed", (r) => {
    if (t0 && r.url().includes("/api/")) log("req failed", path(r), r.failure()?.errorText);
  });
  page.on("response", (r) => {
    if (t0 && r.url().includes("/api/")) log("resp", r.status(), path(r));
  });
  await page.goto(origin);
  await page.locator('input[name="password"]').fill(password);
  await page.locator('button[type="submit"]').click();
  await page.getByText("Online", { exact: true }).first().waitFor({ timeout: 15000 });
  await page.waitForTimeout(1500);
  const status = async () => {
    const text = await page
      .locator("body")
      .innerText()
      .catch(() => "");
    return (
      ["Online", "Offline", "Disconnected", "Loading"].filter((w) => text.includes(w)).join("+") ||
      "-"
    );
  };
  let last = await status();
  log("before outage:", last);
  t0 = Date.now();
  if (mode === "stop") {
    process.kill(pid, "SIGSTOP");
    log("server SIGSTOP");
  } else if (mode === "kill") {
    process.kill(pid, "SIGTERM");
    log("server SIGTERM");
  } else {
    await context.setOffline(true);
    log("context offline");
  }
  if (process.env.SHOW)
    setTimeout(() => {
      log("dispatch visibilitychange+pageshow");
      void page.evaluate(() => {
        document.dispatchEvent(new Event("visibilitychange"));
        window.dispatchEvent(new Event("pageshow"));
      });
    }, 5000);
  const end = outageMs + afterMs;
  let restored = false;
  while (Date.now() - t0 < end) {
    if (!restored && Date.now() - t0 >= outageMs) {
      restored = true;
      if (mode === "stop") {
        process.kill(pid, "SIGCONT");
        log("server SIGCONT");
      } else if (mode === "kill") {
        require("node:child_process").execSync(process.env.RESTART_CMD);
        log("server restarted");
      } else {
        await context.setOffline(false);
        log("context online");
      }
    }
    const s = await status();
    if (s !== last) {
      log("main text:", last, "->", s);
      last = s;
    }
    await page.waitForTimeout(200);
  }
  if (!restored && mode === "stop") process.kill(pid, "SIGCONT");
  log("end:", last);
  await browser.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
