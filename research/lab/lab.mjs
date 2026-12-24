// Isolated Kiteline lab: node research/lab/lab.mjs up --name NAME --port PORT [--devices 2] [--repo DIR]
// Starts one server plus N agents (each a separate "device"), sets the password, binds devices,
// registers workspaces and writes $LAB/lab.json. `down` stops only the processes recorded there.
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, openSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    name: { type: "string" },
    port: { type: "string", default: "8091" },
    devices: { type: "string", default: "1" },
    repo: { type: "string" },
    source: { type: "string" },
  },
});

if (!values.name) {
  throw new Error("--name is required");
}

const source = resolve(values.source ?? join(import.meta.dirname, "../.."));
const root = join(process.env.KITELINE_LAB_ROOT ?? "/var/tmp/kiteline-lab", values.name);
const stateFile = join(root, "lab.json");
const password = "kiteline-lab-password";

function daemon(args, env, log) {
  const out = openSync(join(root, log), "a");
  const child = spawn(process.execPath, args, {
    detached: true,
    stdio: ["ignore", out, out],
    env: { ...process.env, ...env },
  });

  child.unref();

  return child.pid;
}

async function until(check, label) {
  for (let i = 0; i < 100; i++) {
    const value = await Promise.resolve(check()).catch(() => undefined);

    if (value) {
      return value;
    }

    await new Promise((done) => setTimeout(done, 100));
  }

  throw new Error(`Timed out: ${label}`);
}

if (positionals[0] === "down") {
  const state = JSON.parse(readFileSync(stateFile, "utf8"));

  for (const pid of [...state.devices.map((device) => device.pid), state.serverPid]) {
    try {
      process.kill(pid, "SIGTERM");
    } catch {}
  }

  await new Promise((done) => setTimeout(done, 1500));
  rmSync(root, { recursive: true, force: true });
  process.exit(0);
}

if (existsSync(stateFile)) {
  throw new Error(`${stateFile} exists; run down first`);
}

mkdirSync(root, { recursive: true });
const origin = `http://127.0.0.1:${values.port}`;
const version = execFileSync(process.execPath, [join(source, "packages/server/dist/main.js"), "--version"], {
  encoding: "utf8",
  stdio: ["ignore", "pipe", "ignore"],
}).trim();
const serverPid = daemon(
  [join(source, "packages/server/dist/main.js")],
  { KITELINE_DATA_DIR: join(root, "server"), KITELINE_LISTEN_ADDR: `127.0.0.1:${values.port}` },
  "server.log",
);
const setupToken = await until(
  () => /setup token: (\S+)/i.exec(readFileSync(join(root, "server.log"), "utf8"))?.[1],
  "setup token",
);
let cookie = "";

async function call(method, path, body) {
  const response = await fetch(`${origin}${path}?appVersion=${version}`, {
    method,
    headers: {
      origin,
      cookie,
      ...(body ? { "content-type": "application/json" } : {}),
    },
    body: body && JSON.stringify(body),
  });
  const text = await response.text();

  if (!response.ok) {
    throw new Error(`${method} ${path}: ${response.status} ${text}`);
  }

  cookie = response.headers.getSetCookie()[0]?.split(";")[0] ?? cookie;

  return JSON.parse(text);
}

await call("POST", "/api/setup", { password, setupToken });
const devices = [];

for (let i = 1; i <= Number(values.devices); i++) {
  const home = join(root, `device${i}`);
  const env = { KITELINE_AGENT_HOME: home, KITELINE_AGENT_RUN_DIR: join(root, `r${i}`) };
  const { code } = await call("POST", "/api/bindings");
  const agent = join(source, "packages/agent/dist/main.js");
  const bind = spawn(process.execPath, [agent, "bind", "--server", origin], {
    env: { ...process.env, ...env },
    stdio: ["pipe", "pipe", "pipe"],
  });
  let output = "";

  bind.stdout.on("data", (chunk) => (output += chunk));
  bind.stderr.on("data", (chunk) => (output += chunk));
  bind.stdin.end(code + "\n");
  const exit = await new Promise((done) => bind.once("close", done));

  if (exit) {
    throw new Error(output);
  }

  devices.push({ home, env, pid: daemon([agent, "run"], env, `agent${i}.log`) });
}

await until(
  async () => (await call("GET", "/api/devices")).devices.filter((d) => d.status === "online").length === devices.length,
  "devices online",
);

if (values.repo) {
  for (const device of devices) {
    const add = spawn(
      process.execPath,
      [join(source, "packages/agent/dist/main.js"), "workspace", "add", resolve(values.repo), "--json"],
      { env: { ...process.env, ...device.env }, stdio: ["ignore", "pipe", "inherit"] },
    );
    let output = "";

    add.stdout.on("data", (chunk) => (output += chunk));
    await new Promise((done) => add.once("close", done));
    device.workspace = JSON.parse(output).result;
  }
}

const state = { origin, password, serverPid, source, version, devices };

writeFileSync(stateFile, JSON.stringify(state, null, 2));
console.log(JSON.stringify(state, null, 2));
