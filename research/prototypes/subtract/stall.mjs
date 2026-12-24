// A control client that never reads: does the program keep running, and what does the tmux server hold?
import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync, readFileSync } from "node:fs";
const [secs, flags, ...bins] = process.argv.slice(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
for (const T of bins) for (let trial = 0; trial < 4; trial++) {
  const D = mkdtempSync("/tmp/kl-st-"); const S = `${D}/s`;
  writeFileSync(`${D}/c`, "set -g remain-on-exit on\nset -g history-limit 20000\n");
  execFileSync(T, ["-S", S, "-f", `${D}/c`, "new-session", "-d", "-s", "kiteline", "-x", "80", "-y", "24", `bash -c 'i=0; while :; do i=$((i+1)); echo "$i ${"x".repeat(200)}"; [ $((i%200)) = 0 ] && echo $i > ${D}/p.new && mv ${D}/p.new ${D}/p; done'`]);
  const server = Number(execFileSync(T, ["-S", S, "display-message", "-p", "#{pid}"], { encoding: "utf8" }));
  const c = spawn(T, ["-S", S, "-C", "attach", "-E", ...(flags === "-" ? [] : ["-f", flags]), "-t", "kiteline"], { stdio: ["pipe", "pipe", "ignore"] });
  let got = 0, ex = ""; c.stdout.on("data", (d) => { got += d.length; if (d.includes("%exit")) ex = "exit"; if (d.includes("%pause")) ex += "pause "; });
  await sleep(700); c.stdout.pause(); c.stdout.removeAllListeners("data"); c.stdout.pause();
  const at = () => { try { return Number(readFileSync(`${D}/p`, "utf8")); } catch { return 0; } };
  const rss = () => Math.round(Number(/VmRSS:\s+(\d+)/.exec(readFileSync(`/proc/${server}/status`, "utf8"))[1]) / 1024);
  const r0 = rss(); let prev = at(); const rates = [];
  for (let i = 0; i < Number(secs); i++) { await sleep(1000); const n = at(); rates.push(n - prev); prev = n; }
  console.log(execFileSync(T, ["-V"], { encoding: "utf8" }).trim(), flags, "lines/s after reader stopped:", rates.join(" "), "server MB", r0, "->", rss(), "client exited", c.exitCode);
  execFileSync(T, ["-S", S, "kill-server"]); c.kill("SIGKILL"); await sleep(100); rmSync(D, { recursive: true, force: true });
}
