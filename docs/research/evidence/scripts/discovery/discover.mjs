// 用途：以网页登录身份反复调用 repos.discover 直到走完一个工作区，记录调用次数、总时间、
//       每次调用的时间和设备端 agent 进程的 CPU 时间。
// 前置：stack/boot.sh 已启动一套基线；工作区已登记（例如用 env.sh 里的 klrpc workspaces.add）。
// 运行：node discover.mjs <状态目录> <工作区ID> <标签> <agent 进程号>
import { readFileSync } from "node:fs";

const [state, ws, label, pid] = process.argv.slice(2);
const env = Object.fromEntries(
  [...readFileSync(`${state}/env.sh`, "utf8").matchAll(/(KL_\w+)="([^"]*)"/g)].map((m) => [
    m[1],
    m[2],
  ]),
);
const cookie = readFileSync(`${state}/cookies`, "utf8")
  .split("\n")
  .filter((l) => (l && !l.startsWith("#")) || l.startsWith("#HttpOnly_"))
  .map((l) => l.split("\t"))
  .filter((f) => f.length >= 7)
  .map((f) => `${f[5]}=${f[6]}`)
  .join("; ");
const device = JSON.parse(readFileSync(`${state}/devices.json`, "utf8")).devices[0].id;
const cpu = () => {
  const f = readFileSync(`/proc/${pid}/stat`, "utf8").split(") ")[1].split(" ");
  return (Number(f[11]) + Number(f[12])) * 10;
};
async function rpc(method, params) {
  const r = await fetch(`${env.KL_ORIGIN}/api/devices/${device}/rpc?appVersion=${env.KL_VERSION}`, {
    method: "POST",
    headers: {
      origin: env.KL_ORIGIN,
      "content-type": "application/json",
      "x-kiteline-version": env.KL_VERSION,
      cookie,
    },
    body: JSON.stringify({ id: "d" + Math.random(), method, params }),
  });
  return r.json();
}
let cursor,
  calls = 0,
  repos = 0,
  issues = 0;
const per = [];
const t0 = performance.now(),
  c0 = cpu();
for (;;) {
  const s = performance.now();
  const r = await rpc("repos.discover", {
    workspaceId: ws,
    ...(cursor ? { scanCursor: cursor } : {}),
  });
  const ms = performance.now() - s;
  if (r.outcome !== "succeeded") {
    console.log(JSON.stringify(r));
    break;
  }
  calls++;
  repos += r.result.repos.length;
  issues += r.result.issues.length;
  per.push(`${ms.toFixed(0)}ms/${r.result.complete ? "C" : "-"}/${r.result.repos.length}`);
  if (r.result.complete) break;
  cursor = r.result.scanCursor;
}
console.log(
  `${label}: calls=${calls} total=${(performance.now() - t0).toFixed(0)}ms agentCPU=${cpu() - c0}ms repos=${repos} issues=${issues} per=[${per.join(" ")}]`,
);
