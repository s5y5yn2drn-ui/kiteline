// Shared Playwright helper. Usage: const { page, state, close } = await open("main", { mobile: true })
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

const { chromium, devices } = createRequire("/opt/node22/lib/node_modules/")("playwright");

export function labState(name) {
  const root = process.env.KITELINE_LAB_ROOT ?? "/var/tmp/kiteline-lab";

  return JSON.parse(readFileSync(join(root, name, "lab.json"), "utf8"));
}

export async function open(name, { mobile = false, locale = "zh-CN", ...context } = {}) {
  const state = labState(name);
  const browser = await chromium.launch();
  const session = await browser.newContext({
    locale,
    ...(mobile ? devices["Pixel 7"] : { viewport: { width: 1440, height: 900 } }),
    ...context,
  });
  const page = await session.newPage();

  await page.goto(state.origin);
  await page.locator('input[name="password"]').fill(state.password);
  await page.keyboard.press("Enter");
  await page.locator('input[name="password"]').waitFor({ state: "detached" });

  return { browser, context: session, page, state, close: () => browser.close() };
}
