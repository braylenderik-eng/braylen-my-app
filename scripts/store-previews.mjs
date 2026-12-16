// App Store preview videos: records the real game in a device-sized browser and saves
// docs/app/previews/{iphone,ipad}-preview.mp4 (H.264, 30 fps, silent stereo track, under 30 s).
// Everything shown is the game's own fictional league.
//
//   npm run build && npx next start -p 3124     (in one terminal)
//   node scripts/store-previews.mjs http://localhost:3124
//
// Needs Playwright (`npm i -g playwright`) and ffmpeg.
import { createRequire } from "node:module";
import { mkdirSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";

const { chromium, devices } = createRequire(import.meta.url)("playwright");
const base = process.argv[2] ?? "http://localhost:3124";
const out = "docs/app/previews";
mkdirSync(out, { recursive: true });

const DEVICES = {
  // App Store Connect's iPhone preview size is 886 × 1920; the viewport has the same shape.
  iphone: { size: [886, 1920], ctx: { ...devices["iPhone 15 Pro"], viewport: { width: 402, height: 871 }, deviceScaleFactor: 3 } },
  // iPad 13": 1200 × 1600, the same shape as the iPad's 1032 × 1376 screen.
  ipad: { size: [1200, 1600], ctx: { ...devices["iPad Pro 11"], viewport: { width: 1032, height: 1376 }, deviceScaleFactor: 2 } },
};
const MAX_SECONDS = 29.5;

const WIDE_NAMES = { Recruit: "Recruiting", Game: "Game plan" };
const tab = async (p, name) => {
  const phoneTab = p.getByRole("navigation", { name: "Tabs" }).getByRole("link", { name, exact: true });
  if (await phoneTab.isVisible()) return phoneTab.click();
  return p.getByRole("navigation", { name: "Main" }).getByRole("link", { name: WIDE_NAMES[name] ?? name, exact: true }).click();
};
const wait = (p, ms) => p.waitForTimeout(ms);
const glide = async (p, y, ms = 1400) => {
  await p.evaluate((y) => scrollTo({ top: y, behavior: "smooth" }), y);
  await wait(p, ms);
};

const browser = await chromium.launch();
for (const [name, { size, ctx: profile }] of Object.entries(DEVICES).filter(([n]) => !process.env.ONLY || n === process.env.ONLY)) {
  const ctx = await browser.newContext(profile);
  const p = await ctx.newPage();
  await p.goto(base, { waitUntil: "networkidle" });
  await wait(p, 800);

  // Frames come from the browser's own screencast, each with its time, so idle moments keep their length.
  const frames = [];
  let hidden = false;
  const cdp = await ctx.newCDPSession(p);
  cdp.on("Page.screencastFrame", ({ data, metadata, sessionId }) => {
    frames.push({ data, t: metadata.timestamp, hidden });
    cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
  });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 95, maxWidth: size[0], maxHeight: size[1] });
  // Page reloads (title screen, loading) are cut out of the video.
  const offCamera = async (fn) => {
    hidden = true;
    await fn();
    await wait(p, 400);
    hidden = false;
    // The browser sends frames only when the screen changes: nudge it so the settled page is recorded now.
    await p.evaluate(() => (document.body.style.opacity = "0.999"));
    await wait(p, 100);
    await p.evaluate(() => (document.body.style.opacity = ""));
  };

  // The title screen, then the quick start.
  await wait(p, 2000);
  await p.getByRole("button", { name: /Quick start/ }).click();
  await wait(p, 1200);
  await p.getByRole("button", { name: /Hide guide/i }).click().catch(() => {});
  await wait(p, 1200);
  await glide(p, 500);
  await glide(p, 0, 900);

  // Game plan, then a live game at 4×.
  await tab(p, "Game");
  await wait(p, 1800);
  await p.getByRole("button", { name: /^Play live$/i }).first().click();
  await wait(p, 700);
  await p.getByRole("button", { name: "4×" }).click().catch(() => {});
  // The game stops for your calls (4th down, extra point, clock): make them so it keeps moving.
  const call = p.getByRole("button", { name: /^(Go for it|Kick the extra point|Play it straight)/ }).first();
  for (const end = Date.now() + 9000; Date.now() < end; ) {
    if (await call.isVisible().catch(() => false)) {
      await wait(p, 700);
      await call.click().catch(() => {});
    }
    await wait(p, 250);
  }

  // Recruiting: rivals bidding against your offers.
  await offCamera(async () => {
    await p.goto(base + "/recruiting", { waitUntil: "networkidle" });
    await p.getByRole("button", { name: /^Continue/ }).click();
    await wait(p, 900);
  });
  await wait(p, 1000);
  const offered = p.getByRole("button", { name: "Offered", exact: true });
  await offered.click();
  await wait(p, 400);
  await glide(p, await offered.evaluate((el) => el.getBoundingClientRect().top + scrollY - 110), 2200);

  // The transfer portal and the rankings.
  await offCamera(async () => {
    await p.goto(base + "/portal", { waitUntil: "networkidle" });
    await p.getByRole("button", { name: /^Continue/ }).click();
    await wait(p, 900);
  });
  await wait(p, 1200);
  await glide(p, 450, 1800);
  await offCamera(async () => {
    await p.goto(base + "/rankings", { waitUntil: "networkidle" });
    await p.getByRole("button", { name: /^Continue/ }).click();
    await wait(p, 900);
  });
  await wait(p, 2500);
  await cdp.send("Page.stopScreencast");
  await ctx.close();

  // Keep the visible frames on one timeline (each lasts until the next frame), skipping the
  // reloads and the half-navigated frame just before each one, then sample it at 30 fps.
  const dropped = (i) => frames[i].hidden || frames[i + 1]?.hidden;
  const kept = [];
  let clock = 0;
  frames.forEach((f, i) => {
    if (dropped(i)) return;
    let j = i + 1;
    while (j < frames.length && !frames[j].hidden && dropped(j)) j++;
    const end = j < frames.length ? frames[j].t : f.t + 1.5;
    kept.push({ f, at: clock });
    clock += end - f.t;
  });
  const total = Math.min(clock, MAX_SECONDS);
  const dir = mkdtempSync(join(tmpdir(), "preview-"));
  let k = 0;
  for (let n = 0; n < Math.round(total * 30); n++) {
    while (k + 1 < kept.length && kept[k + 1].at <= n / 30) k++;
    writeFileSync(join(dir, `${String(n).padStart(5, "0")}.jpg`), Buffer.from(kept[k].f.data, "base64"));
  }
  const [w, h] = size;
  execFileSync("ffmpeg", [
    "-y", "-loglevel", "error",
    "-framerate", "30", "-i", join(dir, "%05d.jpg"),
    "-f", "lavfi", "-i", "anullsrc=channel_layout=stereo:sample_rate=48000",
    "-vf", `scale=${w}:${h}:force_original_aspect_ratio=decrease,pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2:color=0x0b101c,format=yuv420p`,
    "-c:v", "libx264", "-profile:v", "high", "-preset", "slow", "-crf", "18", "-maxrate", "10M", "-bufsize", "20M",
    "-c:a", "aac", "-b:a", "256k",
    "-shortest", "-movflags", "+faststart",
    `${out}/${name}-preview.mp4`,
  ]);
  rmSync(dir, { recursive: true, force: true });
  console.log(name, `${out}/${name}-preview.mp4`);
}
await browser.close();
