// Store screenshots: drives the real game in a phone-sized browser and saves the shots to
// docs/app/screenshots/. Everything shown is the game's own fictional league.
//
//   npm run build && npx next start -p 3124     (in one terminal)
//   node scripts/store-screenshots.mjs http://localhost:3124
//
// Needs Playwright (`npm i -g playwright`).
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";

const { chromium, devices } = createRequire(import.meta.url)("playwright");
const base = process.argv[2] ?? "http://localhost:3124";
const out = "docs/app/screenshots";
mkdirSync(out, { recursive: true });

const PHONES = {
  // 6.7-inch iPhone: 1290 × 2796, the size App Store Connect asks for.
  // (Playwright's "iPhone 14 Pro Max" leaves out the browser bars; the app has none, so use the full screen.)
  iphone: { ...devices["iPhone 14 Pro Max"], viewport: { width: 430, height: 932 } },
  // Android phone: 1080 × 1920 (Google Play wants the long side at most twice the short side).
  android: { viewport: { width: 360, height: 640 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, userAgent: devices["Pixel 7"].userAgent },
};

const tab = (p, name) => p.getByRole("navigation", { name: "Tabs" }).getByRole("link", { name, exact: true }).click();
const settle = (p, ms = 900) => p.waitForTimeout(ms);

const browser = await chromium.launch();
for (const [phone, profile] of Object.entries(PHONES)) {
  const ctx = await browser.newContext(profile);
  const p = await ctx.newPage();
  const shot = async (name, top = true) => {
    if (top) await p.evaluate(() => scrollTo(0, 0));
    await settle(p, 500);
    await p.screenshot({ path: `${out}/${phone}-${name}.png` });
    console.log(phone, name);
  };
  await p.goto(base, { waitUntil: "networkidle" });
  // The quick start: Lone Star, a playoff push with two weeks left.
  await p.getByRole("button", { name: /Quick start/ }).click();
  await settle(p, 1500);
  await p.getByRole("button", { name: /Hide guide/i }).click().catch(() => {});
  await shot("1-home");

  // Recruiting: the quick start's board already has rivals bidding against your offers.
  await tab(p, "Recruit");
  await settle(p);
  const offered = p.getByRole("button", { name: "Offered", exact: true });
  await offered.click();
  await offered.evaluate((el) => scrollTo(0, el.getBoundingClientRect().top + scrollY - 110));
  await shot("3-recruiting", false);

  // A live game, a few drives in.
  await tab(p, "Game");
  await settle(p);
  await p.getByRole("button", { name: /^Play live$/i }).first().click();
  await settle(p, 800);
  await p.getByRole("button", { name: "4×" }).click().catch(() => {});
  await settle(p, 9000);
  await p.screenshot({ path: `${out}/${phone}-2-live-game.png` });
  console.log(phone, "2-live-game");
  await p.goto(base + "/portal", { waitUntil: "networkidle" });
  await p.getByRole("button", { name: /^Continue/ }).click();
  await settle(p);
  await shot("4-portal");
  await p.goto(base + "/rankings", { waitUntil: "networkidle" });
  await p.getByRole("button", { name: /^Continue/ }).click();
  await settle(p);
  await shot("5-rankings");
  await ctx.close();
}
await browser.close();
