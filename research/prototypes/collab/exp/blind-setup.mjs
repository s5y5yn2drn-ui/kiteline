// Rename the two lab devices to "laptop" and "server", add their workspaces, store a CLI credential.
// node blind-setup.mjs LAB LAPTOP_REPO SERVER_REPO CLI_HOME
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { open } from "../../../lab/browser.mjs";

const [lab, laptop, server, home] = process.argv.slice(2);
const { page, state, close } = await open(lab);
const q = `?appVersion=${state.version ?? "0.5.0"}`;
const call = (method, path, body) => page.evaluate(async ([method, path, body]) => {
  const r = await fetch(path, { method, headers: body ? { "content-type": "application/json" } : {}, body: body && JSON.stringify(body) });
  return { status: r.status, body: await r.json().catch(() => null) };
}, [method, path, body]);
const ka = (d, ...a) => JSON.parse(execFileSync(process.execPath, ["/home/user/kiteline/packages/agent/dist/main.js", ...a, "--json"], { env: { ...process.env, ...d.env }, encoding: "utf8" })).result;
const out = {};
for (const [i, name, repo] of [[0, "laptop", laptop], [1, "server", server]]) {
  const d = state.devices[i];
  const t = ka(d, "targets");
  const id = (t.device ?? t.devices?.[0] ?? t).id;
  const r = await call("PATCH", `/api/devices/${id}${q}`, { name });
  const w = ka(d, "workspace", "add", repo).id;
  out[name] = { id, workspace: w, env: d.env, rename: r.status };
}
const c = await call("POST", `/api/credentials${q}`, { name: "laptop cli", deviceIds: [out.laptop.id, out.server.id], expiresAt: null });
mkdirSync(home, { recursive: true, mode: 0o700 });
writeFileSync(`${home}/credentials.json`, JSON.stringify({ server: state.origin, token: c.body.token }), { mode: 0o600 });
writeFileSync(`${home}/../blind.json`, JSON.stringify(out, null, 1));
console.log(JSON.stringify(out), "credential", c.status);
await close();
