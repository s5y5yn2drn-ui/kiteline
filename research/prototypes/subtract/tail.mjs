// Is the last output of an exiting program in tmux's screen, and in the control stream?
import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
const [n, ...bins] = process.argv.slice(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
for (const T of bins) {
  let screen = 0, stream = 0, slowScreen = 0, slowStream = 0;
  for (const slow of [false, true]) for (let i = 0; i < Number(n); i++) {
    const D = mkdtempSync("/tmp/kl-t-"); const S = `${D}/s`;
    writeFileSync(`${D}/c`, "set -g remain-on-exit on\nset -g history-limit 20000\n");
    execFileSync(T, ["-S", S, "-f", `${D}/c`, "new-session", "-d", "-s", "kiteline", "-x", "80", "-y", "24", `sleep 0.3; seq 1 12000; echo LAST-${i}; exit 23`]);
    const c = spawn(T, ["-S", S, "-C", "attach", "-E", "-t", "kiteline"], { stdio: ["pipe", "pipe", "ignore"] });
    let out = ""; c.stdout.on("data", (d) => (out += d)); if (slow) { c.stdout.pause(); setTimeout(() => c.stdout.resume(), 1200); }
    let dead = ""; for (let k = 0; k < 60 && !dead.startsWith("1"); k++) { await sleep(50); dead = execFileSync(T, ["-S", S, "display-message", "-p", "-t", "kiteline", "#{pane_dead} #{pane_dead_status}"], { encoding: "utf8" }); }
    await sleep(slow ? 900 : 150);
    const cap = execFileSync(T, ["-S", S, "capture-pane", "-p", "-J", "-S", "-", "-t", "kiteline"], { encoding: "utf8", maxBuffer: 1e8 });
    if (!cap.includes(`LAST-${i}`)) slow ? slowScreen++ : screen++;
    if (!out.includes(`LAST-${i}`)) slow ? slowStream++ : stream++;
    try { execFileSync(T, ["-S", S, "kill-server"]); } catch {}
    c.kill(); rmSync(D, { recursive: true, force: true });
  }
  console.log(execFileSync(T, ["-V"], { encoding: "utf8" }).trim(), T.includes("orig") ? "(patched, no flow-control flag)" : "(stock)", { runs: n, missingFromScreen: screen, missingFromStream: stream, slowReaderScreen: slowScreen, slowReaderStream: slowStream });
}
