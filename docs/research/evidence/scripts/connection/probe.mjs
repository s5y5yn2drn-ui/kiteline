// 用途：以网页登录身份连上事件连接（/api/events），发送 watch.set 和 notices.sync，
//       记录 server 回了什么、隔多久；设 UNKNOWN=1 时再发一条未知类型的消息。
// 前置：stack/boot.sh 已启动一套基线；KITELINE_REPO 指向同一份构建好的仓库（借用其中的 ws 包）。
// 运行：KITELINE_REPO=... node probe.mjs <origin> <状态目录>/cookies <版本号>
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";

const require = createRequire(`${process.env.KITELINE_REPO}/packages/server/package.json`);
const { WebSocket } = require("ws");
const [origin, cookieFile, version] = process.argv.slice(2);
const cookie = readFileSync(cookieFile, "utf8")
  .split("\n")
  .filter((l) => l.includes("kiteline_session"))
  .map((l) => l.split("\t"))
  .map((f) => `${f[5]}=${f[6]}`)
  .join("; ");
const url = new URL(`/api/events?appVersion=${version}`, origin);
url.protocol = "ws:";
const t0 = performance.now();
const ms = () => (performance.now() - t0).toFixed(2);
const ws = new WebSocket(url, { headers: { cookie, origin } });
let sentAt = 0;
const log = (...a) => console.log(ms().padStart(9), ...a);
ws.on("ping", () => log("<- protocol ping (invisible to browser JS)"));
ws.on("close", (c, r) => log("close", c, String(r)));
ws.on("message", (d) => {
  const m = JSON.parse(d.toString());
  log(
    "<-",
    m.type,
    sentAt ? `(+${(performance.now() - sentAt).toFixed(2)}ms since last send)` : "",
    m.type === "terminal.notice" ? (m.notice?.kind ?? "") : "",
  );
});
const send = (o) => {
  sentAt = performance.now();
  log("->", JSON.stringify(o));
  ws.send(JSON.stringify(o));
};
ws.on("open", async () => {
  log("open");
  const wait = (n) => new Promise((r) => setTimeout(r, n));
  await wait(300);
  send({ type: "watch.set", targets: [] });
  await wait(300);
  for (let i = 0; i < 5; i++) {
    send({ type: "notices.sync" });
    await wait(200);
  }
  log("back-to-back x2");
  send({ type: "notices.sync" });
  send({ type: "notices.sync" });
  await wait(300);
  if (process.env.UNKNOWN) {
    send({ type: "ping" });
    await wait(300);
  }
  ws.close();
});
