// 用途：统计一份网页构建产物的体积：全部 JS、全部 CSS，以及 index.html 直接引用的首屏文件，各给原始字节和 gzip -9 之后的字节。
// 前置：一份构建好的 packages/web/dist。
// 运行：node bundle-size.mjs <dist 目录>
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

const dir = process.argv[2];
const html = readFileSync(join(dir, "index.html"), "utf8");
const initial = [...html.matchAll(/(?:src|href)="\/?(assets\/[^"]+\.(?:js|css))"/g)].map(
  (m) => m[1],
);
let js = 0;
let jsGz = 0;
let css = 0;
let cssGz = 0;
let init = 0;
let initGz = 0;
for (const name of readdirSync(join(dir, "assets"))) {
  const bytes = readFileSync(join(dir, "assets", name));
  const gz = gzipSync(bytes, { level: 9 }).length;
  if (name.endsWith(".js")) {
    js += bytes.length;
    jsGz += gz;
  }
  if (name.endsWith(".css")) {
    css += bytes.length;
    cssGz += gz;
  }
  if (initial.includes(`assets/${name}`)) {
    init += bytes.length;
    initGz += gz;
  }
}
console.log(JSON.stringify({ js, jsGz, css, cssGz, initial: initial.length, init, initGz }));
