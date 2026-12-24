// Drives a real TUI agent through rounds inside Kiteline and snapshots the worktree at two boundaries:
//   say:  the moment the human submits input        done: the moment the program reports done/idle
// node drive.mjs <lab> <sessionId> <repo> <store> <rounds.json> <out.json>
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [lab, session, repo, store, roundsFile, outFile] = process.argv.slice(2);
const device = JSON.parse(readFileSync(`/var/tmp/kiteline-lab/${lab}/lab.json`, "utf8")).devices[0];
const agent = "/home/user/kiteline/packages/agent/dist/main.js";
const env = { ...process.env, ...device.env };
const cli = (...args) => {
  const text = execFileSync(process.execPath, [agent, "terminal", ...args, "--workspace", device.workspace.id, "--session", session, "--json"], { env, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  const value = JSON.parse(text);
  return value.result ?? value;
};
const git = (args, extra = {}) => execFileSync("git", ["-C", repo, ...args], { encoding: "utf8", env: { ...process.env, GIT_OPTIONAL_LOCKS: "0", ...extra }, maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "ignore"] }).trim();
mkdirSync(join(store, "objects"), { recursive: true });
const own = { GIT_INDEX_FILE: join(store, "index"), GIT_OBJECT_DIRECTORY: join(store, "objects"), GIT_ALTERNATE_OBJECT_DIRECTORIES: git(["rev-parse", "--path-format=absolute", "--git-common-dir"]) + "/objects" };
if (!existsSync(own.GIT_INDEX_FILE)) copyFileSync(join(repo, ".git/index"), own.GIT_INDEX_FILE);
const snapshot = () => { git(["-c", "core.hooksPath=/dev/null", "-c", "core.looseCompression=1", "add", "-A", "."], own); return git(["write-tree"], own); };
const lines = (from, to) => git(["diff", "--numstat", from, to], own).split("\n").filter(Boolean).reduce((sum, row) => { const [a, d] = row.split("\t"); return sum + (Number(a) || 0) + (Number(d) || 0); }, 0);
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const result = existsSync(outFile) ? JSON.parse(readFileSync(outFile, "utf8")) : { base: git(["rev-parse", "HEAD^{tree}"]), rounds: [] };
for (const text of JSON.parse(readFileSync(roundsFile, "utf8"))) {
  const say = snapshot();
  const headBefore = git(["rev-parse", "HEAD"]);
  const sent = cli("send", "--paste", text, "--enter");
  const started = Date.now();
  const states = [];
  let settledAt = 0;
  while (Date.now() - started < 420_000) {
    const root = cli("snapshot").programStatus.find((record) => record.id === "");
    const state = root ? `${root.state}${root.kind ? `/${root.kind}` : ""}` : "none";
    if (states.at(-1)?.state !== state) states.push({ at: Date.now() - started, state });
    if (state.startsWith("blocked")) { cli("send", "--key", "Enter"); }
    // Require the finished state to hold, because a turn may resume after a background task.
    if ((state === "done" || state === "idle") && states.some((s) => s.state === "working")) { settledAt ||= Date.now(); if (Date.now() - settledAt > 3000) break; } else settledAt = 0;
    await sleep(700);
  }
  const done = snapshot();
  const head = git(["rev-parse", "HEAD"]);
  const round = { text, say, done, seconds: Math.round((Date.now() - started) / 1000), states, commits: Number(git(["rev-list", "--count", `${headBefore}..${head}`])), sinceSay: lines(say, done), cumulative: lines(result.base, done), headView: lines(git(["rev-parse", "HEAD^{tree}"]), done) };
  const previous = result.rounds.at(-1);
  round.driftBetweenRounds = previous ? lines(previous.done, say) : 0;
  result.rounds.push(round);
  writeFileSync(outFile, JSON.stringify(result, null, 2));
  console.log(JSON.stringify({ n: result.rounds.length, seconds: round.seconds, sinceSay: round.sinceSay, cumulative: round.cumulative, headView: round.headView, commits: round.commits, drift: round.driftBetweenRounds, states: states.map((s) => `${s.state}@${(s.at / 1000).toFixed(0)}`).join(" ") }));
}
