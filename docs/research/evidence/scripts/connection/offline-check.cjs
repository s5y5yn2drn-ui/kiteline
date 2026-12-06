// 用途：确认 Playwright 的离线模拟对回环地址生效：离线时新的 fetch 和新的 WebSocket 是否失败。
// 前置：stack/boot.sh 已启动一套基线；本机装有 playwright 和 Chromium。
// 运行：node offline-check.cjs <origin>
const { chromium } = require("playwright");

(async () => {
  const origin = process.argv[2];
  const browser = await chromium.launch();
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(origin);
  await context.setOffline(true);
  console.log(
    "fetch while offline:",
    await page.evaluate(() =>
      fetch("/api/version").then(
        (r) => "status " + r.status,
        (e) => "error " + e.message,
      ),
    ),
  );
  console.log(
    "new ws while offline:",
    await page.evaluate(
      () =>
        new Promise((res) => {
          const w = new WebSocket(location.origin.replace("http", "ws") + "/api/events");
          w.onopen = () => res("open");
          w.onclose = (e) => res("close " + e.code);
          setTimeout(() => res("pending 3s"), 3000);
        }),
    ),
  );
  await browser.close();
})();
