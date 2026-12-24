// Does tmux alone hold enough to rebuild a Kiteline display after the recorder/agent is gone?
// Runs a program in Kiteline's private tmux, records the raw control stream into the real recorder
// Model (truth = what the web shows today), then rebuilds a second model only from tmux queries and
// compares cells, colours, scrollback and modes.
// Usage: KL=<built kiteline checkout> node fidelity.mjs <case>|all
import { spawn, execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { setTimeout as delay } from "node:timers/promises";

const KL = process.env.KL ?? "/home/user/kiteline";
const { Model } = await import(join(KL, "packages/terminal-recorder/dist/model.js"));
const { decodeOutput } = await import(join(KL, "packages/terminal-recorder/dist/control.js"));
const node = await import(join(KL, "packages/shared/dist/terminal/node.js"));
const cols = 100;
const rows = 30;
const historyLines = 5000;

export const FORMAT = [
  "pane_width", "pane_height", "alternate_on", "cursor_x", "cursor_y", "cursor_flag",
  "keypad_cursor_flag", "keypad_flag", "insert_flag", "origin_flag", "wrap_flag",
  "mouse_standard_flag", "mouse_button_flag", "mouse_all_flag", "mouse_sgr_flag",
  "scroll_region_upper", "scroll_region_lower", "history_size", "alternate_saved_x", "alternate_saved_y",
].map((name) => `#{${name}}`).join(" ");

export function rebuild(tmux) {
  const v = tmux("display-message", "-p", "-t", "%0", FORMAT).trim().split(" ").map(Number);
  const [w, h, alt, cx, cy, cursor, appCursor, keypad, insert, origin, wrap, m0, m1, m2, sgr, top, bottom, hist, sx, sy] = v;
  const lines = (text) => text.replace(/\n$/, "").split("\n");
  const flow = (list) => list.map((line) => line + "\x1b[0m").join("\r\n");
  // -J keeps soft-wrapped lines joined so the new terminal wraps (and later reflows) them itself.
  const history = hist ? lines(tmux("capture-pane", "-p", "-e", "-J", "-S", "-", "-E", "-1", "-t", "%0")) : [];
  let out = "\x1bc";
  if (history.length) out += flow(history) + "\r\n";
  const place = (text) => lines(text).slice(0, h).map((line, i) => `\x1b[${i + 1};1H${line}\x1b[0m`).join("");
  // Push history fully above the screen before painting absolute rows.
  if (history.length) out += "\r\n".repeat(h - 1);
  if (alt) {
    out += "\x1b[?7l" + place(tmux("capture-pane", "-p", "-e", "-a", "-t", "%0")) + "\x1b[?7h";
    out += `\x1b[${sy + 1};${sx + 1}H\x1b[?1049h`;
  }
  out += "\x1b[?7l" + place(tmux("capture-pane", "-p", "-e", "-t", "%0")) + "\x1b[?7h";
  if (top !== 0 || bottom !== h - 1) out += `\x1b[${top + 1};${bottom + 1}r`;
  if (insert) out += "\x1b[4h";
  if (!wrap) out += "\x1b[?7l";
  if (origin) out += "\x1b[?6h";
  if (appCursor) out += "\x1b[?1h";
  if (keypad) out += "\x1b=";
  if (m0) out += "\x1b[?1000h";
  if (m1) out += "\x1b[?1002h";
  if (m2) out += "\x1b[?1003h";
  if (sgr) out += "\x1b[?1006h";
  out += `\x1b[${cy + 1};${cx + 1}H\x1b[?25${cursor ? "h" : "l"}`;
  return { w, h, data: out };
}

function modelOf() {
  return new Model({ cols, rows, historyLines }, { fault: (e) => console.error("FAULT", e), backlogChanged: () => {} });
}

function grid(terminal, which) {
  const buffer = terminal.buffer[which];
  const cell = buffer.getNullCell();
  const list = [];
  for (let y = 0; y < buffer.length; y++) {
    const line = buffer.getLine(y);
    const cells = [];
    for (let x = 0; x < terminal.cols; x++) {
      line.getCell(x, cell);
      cells.push([cell.getChars() || " ", cell.getWidth(), cell.getFgColorMode(), cell.getFgColor(), cell.getBgColorMode(), cell.getBgColor(), cell.isBold(), cell.isDim(), cell.isItalic(), cell.isUnderline(), cell.isInverse(), cell.isStrikethrough()].join("|"));
    }
    list.push({ text: line.translateToString(true), cells, wrapped: line.isWrapped });
  }
  return list;
}

function compare(name, a, b) {
  const report = [];
  for (const which of ["active", "normal"]) {
    const A = grid(a, which);
    const B = grid(b, which);
    let text = 0, style = 0, wrapped = 0;
    const n = Math.max(A.length, B.length);
    const samples = [];
    for (let i = 1; i <= n; i++) {
      const x = A[A.length - i], y = B[B.length - i];
      if (!x || !y) { text++; continue; }
      if (x.text !== y.text) { text++; if (samples.length < 3) samples.push([x.text.slice(0, 90), y.text.slice(0, 90)]); }
      else if (x.cells.some((c, k) => c !== y.cells[k])) style++;
      if (x.wrapped !== y.wrapped) wrapped++;
    }
    report.push(`${which}: lines ${A.length}/${B.length} textDiff=${text} styleOnlyDiff=${style} wrapDiff=${wrapped}`);
    for (const [x, y] of samples) report.push(`    truth |${x}|\n    tmux  |${y}|`);
  }
  const modes = (t) => ({ ...t.modes, cursor: [t.buffer.active.cursorX, t.buffer.active.cursorY], type: t.buffer.active.type });
  const ma = modes(a), mb = modes(b);
  const diff = Object.keys(ma).filter((k) => JSON.stringify(ma[k]) !== JSON.stringify(mb[k])).map((k) => `${k}: ${JSON.stringify(ma[k])} -> ${JSON.stringify(mb[k])}`);
  report.push(`modes lost: ${diff.length ? diff.join("; ") : "none"}`);
  console.log(`\n### ${name}\n${report.join("\n")}`);
}

export async function runCase(name, command, drive = async () => {}, { env = {}, cwd } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "klf-"));
  const socket = join(dir, "s");
  const conf = join(dir, "c");
  writeFileSync(conf, node.terminalPreset({ historyLines, cols, rows }));
  const environment = { ...node.tmuxEnvironment(), LC_ALL: "C.UTF-8", ...env };
  // This container's variables describe the outer research session; a nested CLI must not inherit them.
  for (const name of ["CLAUDE_CODE_DISABLE_TERMINAL_TITLE", "CLAUDECODE", "CLAUDE_CODE_SESSION_ID", "CLAUDE_CODE_MESSAGING_SOCKET", "CLAUDE_CODE_MESSAGING_TOKEN", "CLAUDE_CODE_CHILD_SESSION", "CLAUDE_CODE_CHILD_NOTES_DIR"]) delete environment[name];
  const tmux = (...args) => execFileSync(node.tmuxBinary, ["-S", socket, ...args], { encoding: "utf8", env: environment, maxBuffer: 1 << 28 });
  const model = modelOf();
  const child = spawn(node.tmuxBinary, ["-S", socket, "-f", conf, "-u", "-C", "new-session", "-f", "flow-control", "-s", "kiteline", "-x", String(cols), "-y", String(rows), "/bin/bash", "-c", command], { env: environment, cwd });
  let rest = Buffer.alloc(0), raw = 0;
  const chunks = [];
  child.stdout.on("data", (data) => {
    rest = Buffer.concat([rest, data]);
    for (let i; (i = rest.indexOf(10)) >= 0; rest = rest.subarray(i + 1)) {
      const line = rest.subarray(0, i);
      if (line.subarray(0, 8).toString() === "%output ") {
        const body = decodeOutput(line.subarray(line.indexOf(32, 8) + 1));
        raw += body.length; chunks.push(Buffer.from(body));
        model.output(Buffer.from(body));
      }
    }
  });
  try {
    await delay(700);
    await drive({ tmux, key: (...keys) => tmux("send-keys", "-t", "%0", ...keys), model });
    let last = -1;
    for (let i = 0; i < 80 && last !== raw; i++) { last = raw; await delay(250); }
    await model.ordered(() => {});
    const t0 = performance.now();
    const built = rebuild(tmux);
    const ms = performance.now() - t0;
    const second = modelOf();
    second.output(Buffer.from(built.data));
    await second.ordered(() => {});
    console.log(`\n[${name}] raw=${raw}B rebuild=${built.data.length}B in ${ms.toFixed(0)}ms`);
    compare(name, model.terminal, second.terminal);
    await second.dispose();
    return Buffer.concat(chunks);
  } finally {
    try { tmux("kill-server"); } catch {}
    child.kill();
    await model.dispose();
    rmSync(dir, { recursive: true, force: true });
  }
}

const cases = {
  colours: ["for i in $(seq 1 400); do printf '\\033[38;5;%dmline %d \\033[1mbold\\033[0m \\033[48;2;10;20;%dmrgb\\033[0m\\n' $((i%256)) $i $((i%256)); done; sleep 60"],
  wraps: ["for i in $(seq 1 300); do printf 'long %d ' $i; head -c 260 /dev/zero | tr '\\0' 'x'; echo; done; sleep 60"],
  cjk: ["for i in $(seq 1 200); do echo \"第 $i 行：中文宽字符与 emoji 🚀 混排，用来检查宽度和折行是否一致，再长一点点，再长一点点，再长一点点，再长一点点，直到超过一百列为止\"; done; sleep 60"],
  gitlog: ["git -C /home/user/kiteline --no-pager log --color=always --stat -60; sleep 60"],
  vim: ["vim -u NONE -c 'set mouse=a number' /home/user/kiteline/docs/design/terminal.md", async ({ key }) => { await delay(1200); key("50j"); await delay(300); }],
  // Real Claude Code in a throwaway repo: one tiny haiku task that must stop at an edit permission prompt.
  claude: ["claude --model haiku --disallowedTools SendMessage,ListAgents", async ({ key, tmux }) => {
    const screen = () => tmux("capture-pane", "-p", "-t", "%0");
    for (let i = 0; i < 60 && !/trust|Welcome|\\? for|❯/i.test(screen()); i++) await delay(500);
    // The folder is an empty repo made for this test; CLAUDE_CONFIG_DIR keeps the answer out of ~/.claude.
    if (/Trust this folder/i.test(screen())) { key("Down"); await delay(300); key("Enter"); await delay(5000); }
    key("-l", "Create hello.txt containing the word hi, then stop."); await delay(500); key("Enter");
    for (let i = 0; i < 80 && !/Do you want|permission|Esc to cancel/i.test(screen()); i++) await delay(500);
    console.log(screen());
  }],
  less: ["seq 1 300; less /home/user/kiteline/README.md", async ({ key }) => { await delay(800); key("Space"); }],
};

if (process.argv[1] === import.meta.filename) {
  const wanted = process.argv[2] ?? "all";
  for (const [name, [command, drive]] of Object.entries(cases)) {
    if (wanted === name || (wanted === "all" && name !== "claude")) await runCase(name, command, drive, { cwd: process.env.CASE_CWD });
  }
}
