// node rpc.mjs <lab> <method> '<json params>'  — calls a device RPC through the lab server as the browser does.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
export async function client(lab) {
  const root = `/var/tmp/kiteline-lab/${lab}`;
  const s = JSON.parse(readFileSync(`${root}/lab.json`, "utf8"));
  // One login per lab: the server rightly limits repeated password attempts.
  const jar = `${root}/cookie`;
  let cookie = existsSync(jar) ? readFileSync(jar, "utf8") : "";
  const call = async (method, path, body) => {
    const r = await fetch(`${s.origin}${path}?appVersion=${s.version}`, { method, headers: { origin: s.origin, cookie, ...(body ? { "content-type": "application/json" } : {}) }, body: body && JSON.stringify(body) });
    const text = await r.text();
    if (!r.ok) throw new Error(`${path} ${r.status} ${text}`);
    const set = r.headers.getSetCookie()[0]?.split(";")[0];
    if (set) { cookie = set; writeFileSync(jar, cookie, { mode: 0o600 }); }
    return text ? JSON.parse(text) : undefined;
  };
  if (!cookie) await call("POST", "/api/login", { password: s.password });
  const device = (await call("GET", "/api/devices")).devices[0];
  const workspaceId = s.devices[0].workspace.id;
  const rpc = async (method, params = {}) => {
    const v = await call("POST", `/api/devices/${device.id}/rpc`, { id: randomBytes(16).toString("hex"), method, params: { workspaceId, ...params } });
    if (v.outcome && v.outcome !== "succeeded") throw new Error(JSON.stringify(v));
    return v.result ?? v;
  };
  return { rpc, state: s, workspaceId, deviceId: device.id };
}
if (process.argv[1] === import.meta.filename) {
  const c = await client(process.argv[2]);
  console.log(JSON.stringify(await c.rpc(process.argv[3], JSON.parse(process.argv[4] ?? "{}")), null, 1));
}
