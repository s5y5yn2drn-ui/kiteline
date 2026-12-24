// Runs inside its own Kiteline terminal. The human answers here, from a phone or a desktop.
import { readFileSync, writeFileSync, renameSync } from "node:fs";
import { createInterface } from "node:readline";

const [questionFile, answerFile] = process.argv.slice(2);
const q = JSON.parse(readFileSync(questionFile, "utf8"));
const b64 = (s) => Buffer.from(s.replace(/[\x00-\x1f\x7f-\x9f]+/g, " ").slice(0, 700)).toString("base64");
const status = (s) => process.stdout.write(`\x1b]7501;${s}\x1b\\`);
const bold = (s) => `\x1b[1m${s}\x1b[0m`;
const dim = (s) => `\x1b[2m${s}\x1b[0m`;

console.log(dim(`An agent${q.from ? ` in terminal ${q.from}` : ""} asks (${q.cwd})\n`));
if (q.file) console.log(readFileSync(q.file, "utf8") + "\n" + dim(`— ${q.file}\n`));
console.log(bold(q.question) + "\n");
q.options.forEach((o, i) => console.log(`  ${i + 1}. ${o}`));
console.log(dim(q.options.length ? "\nType a number, or your own words, then Enter." : "\nType your answer, then Enter."));
status(`state=blocked:kind=question:app=kiteline-ask:msg=${b64(q.question + (q.options.length ? ` (${q.options.join(" · ")})` : ""))}`);
const rl = createInterface({ input: process.stdin, output: process.stdout, prompt: "> " });
rl.prompt();
rl.on("line", (line) => {
  const t = line.trim();
  if (!t) return rl.prompt();
  const n = /^\d+$/.test(t) ? q.options[Number(t) - 1] : undefined;
  writeFileSync(answerFile + ".tmp", JSON.stringify({ answer: n ?? t, at: new Date().toISOString() }));
  renameSync(answerFile + ".tmp", answerFile);
  status("state=clear");
  process.exit(0);
});
