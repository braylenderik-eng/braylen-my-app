// Renders the app art from resources/art.html with Playwright: icon.png (1024, iPhone), the Android
// adaptive icon's layers (the logo inside the 66% safe zone, and its background), and splash.png
// (2732). Then `npx @capacitor/assets generate` makes every native size from them.
import { createRequire } from "node:module";
import { resolve } from "node:path";

// Playwright isn't a project dependency: use any installed copy (`npm i -g playwright` on a Mac).
const { chromium } = createRequire(import.meta.url)("playwright");

const page = resolve("resources/art.html");
const browser = await chromium.launch();
for (const [file, size, logo, cls, transparent] of [
  ["resources/icon.png", 1024, 1, "icon", false],
  ["resources/icon-foreground.png", 1024, 0.6, "bare", true],
  ["resources/icon-background.png", 1024, 0, "icon", false],
  ["resources/splash.png", 2732, 0.9, "", false],
  ["resources/splash-dark.png", 2732, 0.9, "", false],
]) {
  const p = await browser.newPage({ viewport: { width: size, height: size } });
  await p.goto("file://" + page);
  await p.evaluate(([s, l, c]) => {
    document.documentElement.style.setProperty("--s", `${s}px`);
    document.documentElement.style.setProperty("--logo", String(l));
    document.body.className = c;
  }, [size, logo, cls]);
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: file, omitBackground: transparent });
  await p.close();
}
await browser.close();
