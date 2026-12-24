// One human turn against a real TUI agent in the prototype lab, then the line counts of every view.
// node round.mjs <lab> <sessionId> <repoDir> <log.json> <text|-> [--mark]   ('-' only reports)
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { client } from "./rpc.mjs";
const [lab, sessionId, dir, logFile, text] = process.argv.slice(2);
const { rpc } = await client(lab);
const git = (...a) => execFileSync("git", ["-C", dir, "--no-optional-locks", ...a], { encoding: "utf8", maxBuffer: 1 << 28 }).trim();
const repoId = (await rpc("repos.discover")).repos[0].id;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const approvals = []; const states = []; const started = Date.now();
const head = git("rev-parse", "HEAD");
if (text !== "-") {
  if (text !== "+") await rpc("sessions.send", { sessionId, input: { type: "paste", text, enter: true } });
  let settled = 0;
  while (Date.now() - started < 540_000) {
    const root = (await rpc("sessions.snapshot", { sessionId })).programStatus.find((p) => p.id === "");
    const state = root ? root.state + (root.kind ? `/${root.kind}` : "") : "none";
    if (states.at(-1)?.[0] !== state) states.push([state, Math.round((Date.now() - started) / 1000)]);
    if (state === "blocked/permission") {
      // Approve one local command at a time and log it; anything else stops the run for a person to look at.
      const screen = (await rpc("sessions.snapshot", { sessionId })).screen.map((l) => l.text).join("\n");
      const asked = screen.split(/╌{20,}/)[1]?.replace(/^ ?│ ?/gm, "").trim() ?? "";
      const risky = !asked || /\b(curl|wget|ssh|scp|sudo|npm|pnpm|npx|pip|push|fetch|pull|rm -r|rm -f|kill|chmod|claude)\b|\/root|~\/|\.\.\/\.\./.test(asked);
      approvals.push({ asked, approved: !risky });
      if (risky || !/❯ 1\. Yes/.test(screen)) { console.log("STOPPED FOR REVIEW:\n" + screen); break; }
      await rpc("sessions.send", { sessionId, input: { type: "key", key: "Enter" } }); await sleep(1200); settled = 0;
    }
    else if (state.startsWith("blocked")) { settled ||= Date.now(); if (Date.now() - settled > 4000) break; }
    else if (["done", "idle"].includes(state) && states.some((s) => s[0] === "working" || text === "+")) { settled ||= Date.now(); if (Date.now() - settled > 3000) break; }
    else settled = 0;
    await sleep(600);
  }
}
const seen = await rpc("git.compare", { repoId });
const sum = (rows) => rows.reduce((n, r) => n + (r.additions ?? 0) + (r.deletions ?? 0), 0);
const num = (...a) => git("diff", "--numstat", ...a).split("\n").filter(Boolean).reduce((n, l) => { const [x, y] = l.split("\t"); return n + (+x || 0) + (+y || 0); }, 0);
const untracked = git("ls-files", "-o", "--exclude-standard").split("\n").filter(Boolean).reduce((n, f) => n + readFileSync(`${dir}/${f}`, "utf8").split("\n").length - 1, 0);
const row = { text, states: states.map((x) => x.join("@")).join(" "), approvals: approvals.map((a) => a.asked.slice(0, 200)), unseen: sum(seen.files), files: seen.files.map((f) => `${f.status} ${f.path} +${f.additions ?? 0} -${f.deletions ?? 0}`), head: num("HEAD") + untracked, branch: num(git("merge-base", "HEAD", "origin/main")) + untracked, commits: +git("rev-list", "--count", `${head}..HEAD`) };
const log = existsSync(logFile) ? JSON.parse(readFileSync(logFile, "utf8")) : [];
if (text !== "-") { log.push(row); writeFileSync(logFile, JSON.stringify(log, null, 1)); }
console.log(JSON.stringify(row, null, 1));
if (process.argv.includes("--mark")) { await rpc("git.markSeen", { repoId, tree: seen.seenTree }); console.log("marked all seen"); }
