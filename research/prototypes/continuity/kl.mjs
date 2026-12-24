#!/usr/bin/env node
// kl [command…] : start in the terminal you already use; the session is a Kiteline terminal from the first byte.
// kl -r [name|id] : pick up a terminal here. Prototype: talks to the local agent CLI and the session's own tmux socket.
// The program's bytes go straight to this terminal, so scrollback, search, selection, images and links stay native.
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { existsSync, realpathSync } from "node:fs";
import { basename, join } from "node:path";

const agent = process.env.KL_AGENT, runDir = process.env.KITELINE_AGENT_RUN_DIR;
const cli = (...a) => { const r = JSON.parse(execFileSync(process.execPath, [agent, ...a, "--json"], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] })); return r.result; };
const quote = (s) => (/^[\w@%+=:,./-]+$/.test(s) ? s : `'${s.replaceAll("'", `'\\''`)}'`);
const args = process.argv.slice(2), here = realpathSync(process.cwd());

function workspace() {
  const all = cli("workspace", "list").workspaces.map((w) => ({ ...w, path: realpathSync(w.path) }));
  const inside = all.filter((w) => here === w.path || here.startsWith(w.path + "/")).sort((a, b) => b.path.length - a.path.length)[0];
  return inside ?? cli("workspace", "add", "--path", here);
}

let id;
if (args[0] === "-r") {
  const all = cli("terminal", "list").sessions, want = args[1];
  id = (want ? all.find((s) => s.id === want || s.name === want) : all.sort((a, b) => b.createdAt - a.createdAt)[0])?.id;
  if (!id) { console.error("no such terminal"); process.exit(1); }
} else {
  const w = workspace(), command = args.map(quote).join(" ");
  const inner = here === w.path ? command : `cd ${quote(here)} && ${command || 'exec "$SHELL" -l'}`;
  id = cli("terminal", "create", "--workspace", w.id, "--name", args[0] ? basename(args[0]) : "shell", ...(inner ? ["--command", inner] : [])).id;
}

const dir = join(runDir, id), tmux = existsSync(join(dir, "tmux")) ? join(dir, "tmux") : process.env.KL_TMUX, socket = join(dir, "tmux.sock");
const size = () => `${process.stdout.columns ?? 80}x${process.stdout.rows ?? 24}`;
const control = spawn(tmux, ["-S", socket, "-u", "-C", "attach-session", "-t", "kiteline"], { stdio: ["pipe", "pipe", "ignore"] });
const send = (line) => control.stdin.write(line + "\n");
const out = (b) => process.stdout.write(b);

// tmux already answers these; letting the outer terminal answer too would type a second reply into the program.
const answered = /\x1b\[(?:0?c|>0?c|=0?c|>0?q|[56]n|\?6n|\?u|1[468]t)|\x1b\](?:1[01];\?|7501;\?)(?:\x07|\x1b\\)/g;
let held = "";
function program(bytes) {
  let text = held + bytes.toString("latin1");
  const esc = text.lastIndexOf("\x1b");
  held = "";
  // Hold back only a possible unfinished query, never image data.
  if (esc >= 0 && text.length - esc < 16 && /^\x1b(?:$|\[[>=?0-9]*$|\][0-9;?]*(?:\x1b)?$)/.test(text.slice(esc))) { held = text.slice(esc); text = text.slice(0, esc); }
  out(Buffer.from(text.replace(answered, ""), "latin1"));
}
const unescape = (b) => { const o = Buffer.allocUnsafe(b.length); let n = 0; for (let i = 0; i < b.length; i++) { if (b[i] === 92 && i + 3 < b.length) { o[n++] = ((b[i + 1] - 48) << 6) | ((b[i + 2] - 48) << 3) | (b[i + 3] - 48); i += 3; } else o[n++] = b[i]; } return o.subarray(0, n); };

const fmt = "#{alternate_on} #{cursor_x} #{cursor_y} #{mouse_standard_flag}#{mouse_button_flag}#{mouse_all_flag}#{mouse_sgr_flag} #{keypad_cursor_flag}#{keypad_flag} #{cursor_flag} #{pane_width}x#{pane_height}";
let block, blocks = [], live = false, ended;
function painted([, , history, normal, screen, state]) {
  const [alt, x, y, mouse, keypad, cursor] = state[0].toString().split(" "), eol = Buffer.from("\r\n"), rows = (r) => r.flatMap((l, i) => (i ? [eol, l] : [l]));
  const body = []; if (history.length) body.push(...rows(history), eol);
  if (alt === "1") body.push(...rows(normal), Buffer.from("\x1b[?1049h\x1b[H")); 
  body.push(...rows(screen), Buffer.from(`\x1b[m\x1b[${+y + 1};${+x + 1}H`));
  const mode = [mouse[0] === "1" && "?1000h", mouse[1] === "1" && "?1002h", mouse[2] === "1" && "?1003h", mouse[3] === "1" && "?1006h", keypad[0] === "1" && "?1h", cursor === "0" && "?25l"].filter(Boolean).map((m) => `\x1b[${m}`).join("");
  out(Buffer.concat([...body, Buffer.from(mode)]));
  live = true;
}
let rest = Buffer.alloc(0), width;
control.stdout.on("data", (d) => {
  rest = rest.length ? Buffer.concat([rest, d]) : d;
  for (let i; (i = rest.indexOf(10)) >= 0; rest = rest.subarray(i + 1)) {
    const line = rest.subarray(0, i), head = line.subarray(0, 12).toString("latin1");
    if (block) { if (head.startsWith("%end") || head.startsWith("%error")) { if (!live) { blocks.push(block); if (blocks.length === 6) painted(blocks); } block = undefined; } else block.push(Buffer.from(line)); }
    else if (head.startsWith("%begin")) block = [];
    else if (head.startsWith("%output ")) { if (live) program(unescape(line.subarray(line.indexOf(32, 8) + 1))); }
    else if (head.startsWith("%layout-c")) width = /,?(\d+x\d+),0,0/.exec(line.toString("latin1"))?.[1];
    else if (head.startsWith("%exit")) finish();
  }
});
send(`refresh-client -C ${size()}`);
setTimeout(() => { send("capture-pane -p -e -J -S - -E -1"); send("capture-pane -p -e -a -q"); send("capture-pane -p -e"); send(`display-message -p "${fmt}"`); }, 60);

// Node keeps newline translation on; programs need bare line feeds.
const saved = process.stdin.isTTY ? spawnSync("stty", ["-g"], { stdio: ["inherit", "pipe", "ignore"] }).stdout.toString().trim() : "";
if (saved) spawnSync("stty", ["raw", "-echo"], { stdio: "inherit" });
process.stdin.on("data", (d) => {
  // Ctrl+\ twice leaves; everything else belongs to the program.
  if (d.length === 1 && d[0] === 0x1c) { if (Date.now() - ended < 600) return finish(true); ended = Date.now(); return; }
  // Whoever types decides the size, as on the web.
  if (width && width !== size()) { width = undefined; send("select-window -t kiteline"); send(`refresh-client -C ${size()}`); }
  for (let i = 0; i < d.length; i += 256) send("send-keys -H " + [...d.subarray(i, i + 256)].map((b) => b.toString(16)).join(" "));
});
process.stdout.on("resize", () => send(`refresh-client -C ${size()}`));
for (const s of ["SIGHUP", "SIGTERM"]) process.on(s, () => finish(true));
let finished = false;
function finish(left = false) {
  if (finished) return; finished = true;
  if (saved) spawnSync("stty", [saved], { stdio: "inherit" });
  out("\x1b[?1049l\x1b[?1000l\x1b[?1002l\x1b[?1003l\x1b[?1006l\x1b[?1004l\x1b[?2004l\x1b[?25h\x1b[<u\x1b[m");
  if (left) out(`\r\n[left running — kl -r ${id}]\r\n`);
  control.stdin.end(); setTimeout(() => process.exit(0), 50);
}
control.on("close", () => finish());
