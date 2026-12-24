// How long a flooding program runs inside a terminal: Kiteline (main), prototype and bare tmux.
import { execFileSync } from "node:child_process";
import { readFileSync, rmSync, existsSync } from "node:fs";
const [name, log] = process.argv.slice(2);
const state = JSON.parse(readFileSync(`/var/tmp/kiteline-lab/${name}/lab.json`, "utf8"));
const d = state.devices[0];
const env = { ...process.env, ...d.env };
const cli = (...a) => execFileSync(process.execPath, [`${state.source}/packages/agent/dist/main.js`, ...a], { env, encoding: "utf8" });
const out = `/tmp/claude-0/s/719184418406/scratchpad/subtract/flood-${name}.txt`;
rmSync(out, { force: true });
const r = cli("terminal", "create", "--workspace", d.workspace.id, "--command", `bash -c 'S=$(date +%s%N); cat ${log}; E=$(date +%s%N); echo $(( (E-S)/1000000 )) > ${out}; exec cat'`);
for (let i = 0; i < 600 && !existsSync(out); i++) await new Promise((d) => setTimeout(d, 100));
await new Promise((d) => setTimeout(d, 100));
console.log(name, "ms", readFileSync(out, "utf8").trim());
console.log(r.split("\n")[0]);
