import { execSync } from "node:child_process"; import { readFileSync } from "node:fs"; import { open } from "/home/user/kiteline/research/lab/browser.mjs";
const [lab] = process.argv.slice(2); const st = JSON.parse(readFileSync(`/var/tmp/kiteline-lab/${lab}/lab.json`)), d = st.devices[0], env = { ...process.env, ...d.env }, W = d.workspace.id;
const run = (a) => execSync(`node ${st.source}/packages/agent/dist/main.js terminal ${a} 2>/dev/null`, { env, encoding: "utf8" });
const mk = (n, c) => JSON.parse(run(`create --workspace ${W} --name ${n} --command '${c}' --json`)).result.id;
const { page, close } = await open(lab, {}); const dev = JSON.parse(readFileSync(d.home + "/connection.json")).deviceId;
const go = async (s, ms = 9000) => { await page.goto(`${st.origin}/devices/${dev}/workspaces/${W}/terminal?session=${s}`); await page.waitForTimeout(ms); await page.locator(".xterm-helper-textarea").first().focus(); };
const scr = (s) => run(`snapshot --workspace ${W} --session ${s}`).split("\n").map(l => l.trimEnd()).filter(Boolean);
const K = page.keyboard, w = (ms) => page.waitForTimeout(ms); const R = (n, ok, x = "") => console.log(`${ok ? "ok  " : "FAIL"} ${n} ${ok ? "" : x}`);
for (const [name, cmd] of [["claude", "claude --model haiku --disallowedTools SendMessage,ListAgents"], ["codex", "HOME=/var/tmp/kl-cont/home /var/tmp/kl-cont/codexbin/x86_64-unknown-linux-musl/bin/codex"]]) {
  const s = mk(name, cmd); await go(s, 11000); await page.reload(); await w(3500); await page.locator(".xterm-helper-textarea").first().focus();
  await K.type("alpha"); await K.press("Shift+Enter"); await K.type("beta"); await w(700); let t = scr(s).join("\n");
  R(`${name}: Shift+Enter after reload`, /alpha *\n+[^\n]*beta/.test(t) && !/Working|interrupt/.test(t), t.slice(-400));
  await K.press("Backspace"); await K.press("Backspace"); await w(500); R(`${name}: Backspace`, /be *$/m.test(scr(s).join("\n")) || /\bbe\b/.test(scr(s).join("\n")), scr(s).slice(-6).join("\n"));
  await K.press("ArrowLeft"); await K.press("ArrowLeft"); await K.type("X"); await w(500); R(`${name}: arrows`, /Xbe/.test(scr(s).join("\n")), scr(s).slice(-6).join("\n"));
  await K.press("Control+a"); await K.insertText("中文输入，宽字符"); await w(700); R(`${name}: Chinese text`, /中文输入，宽字符/.test(scr(s).join("\n").replace(/ /g, "")), scr(s).slice(-6).join("\n"));
  await K.press("Control+c"); await w(900); R(`${name}: Ctrl+C clears`, !/Xbe/.test(scr(s).slice(-8).join("\n")), scr(s).slice(-6).join("\n"));
  run(`end --workspace ${W} --session ${s}`);
}
// a program that pushes the mode and is killed must not poison the shell
const s = mk("leak", "bash --norc"); await go(s, 2500); await K.type(`python3 -c "import os,sys;sys.stdout.write(chr(27)+'[>5u');sys.stdout.flush();os.kill(os.getpid(),9)"`); await K.press("Enter"); await w(900);
await K.type("sleep 100"); await K.press("Enter"); await w(500); await K.press("Control+c"); await w(700); await K.type("echo alive$((1+1))"); await K.press("Enter"); await w(700); const t = scr(s); R("shell: Ctrl+C after a killed program left the mode on", t.some(l => /^alive2/.test(l)), "\n" + t.slice(-5).join("\n"));
run(`end --workspace ${W} --session ${s}`); await close();
