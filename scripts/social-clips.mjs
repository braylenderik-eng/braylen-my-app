// Vertical social clips (TikTok, Reels, Shorts): records the real game on a phone-sized screen with a
// big caption and an end card, and saves docs/marketing/clips/*.mp4 (1080 × 1920, 30 fps, silent track,
// so a trending sound can be added in the app). Everything shown is the game's own fictional league.
//
//   npm run build && npx next start -p 3124     (in one terminal)
//   node scripts/social-clips.mjs http://localhost:3124 [clip-name]
//
// Needs Playwright (`npm i -g playwright`) and ffmpeg.
import { createRequire } from "node:module";
import { mkdirSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";

const { chromium, devices } = createRequire(import.meta.url)("playwright");
const base = process.argv[2] ?? "http://localhost:3124";
const only = process.argv[3];
const out = "docs/marketing/clips";
mkdirSync(out, { recursive: true });

const SIZE = [1080, 1920];
const PHONE = { viewport: { width: 360, height: 640 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, userAgent: devices["Pixel 7"].userAgent };
const RED = "#ff3b4f";
const red = (s) => `<span style="color:${RED}">${s}</span>`;

const wait = (p, ms) => p.waitForTimeout(ms);
const glide = async (p, y, ms = 1400) => {
  await p.evaluate((y) => scrollTo({ top: y, behavior: "smooth" }), y);
  await wait(p, ms);
};
const resume = async (p, path) => {
  await p.goto(base + path, { waitUntil: "networkidle" });
  await p.getByRole("button", { name: /^Continue/ }).click().catch(() => {});
  await wait(p, 900);
};
const quickStart = async (p) => {
  await p.goto(base, { waitUntil: "networkidle" });
  await wait(p, 800);
  await p.getByRole("button", { name: /Quick start/ }).click();
  await wait(p, 1200);
  await p.getByRole("button", { name: /Hide guide/i }).click().catch(() => {});
};

// The caption sits in the upper third, clear of TikTok's tabs (top) and its buttons and caption (right, bottom).
async function setCaption(p, html) {
  await p.evaluate((html) => {
    let el = document.getElementById("pw-caption");
    if (!el) {
      el = document.createElement("div");
      el.id = "pw-caption";
      el.className = "font-display";
      Object.assign(el.style, {
        position: "fixed", left: "28px", right: "28px", top: "13%", zIndex: "2147483647", pointerEvents: "none",
        textAlign: "center", fontSize: "27px", lineHeight: "1.12", fontWeight: "700", letterSpacing: "0.01em",
        textTransform: "uppercase", color: "#fff", background: "rgba(8,12,22,0.88)", borderRadius: "14px",
        padding: "14px 16px", boxShadow: "0 8px 30px rgba(0,0,0,0.6)", border: "1px solid rgba(255,255,255,0.08)",
      });
      document.body.appendChild(el);
    }
    el.innerHTML = html;
    el.style.display = html ? "block" : "none";
  }, html);
}

async function endCard(p) {
  await p.evaluate(() => {
    document.getElementById("pw-caption")?.remove();
    const el = document.createElement("div");
    el.className = "font-display";
    Object.assign(el.style, {
      position: "fixed", inset: "0", zIndex: "2147483647", display: "flex", flexDirection: "column",
      alignItems: "center", justifyContent: "center", gap: "14px", textAlign: "center", padding: "0 30px",
      background: "radial-gradient(circle at 50% 40%, #1a2236 0%, #0b101c 70%)", color: "#fff",
    });
    el.innerHTML = `
      <div style="font-size:15px;letter-spacing:.3em;color:#f2b33d">COLLEGE FOOTBALL GM</div>
      <div style="font-size:58px;font-weight:700;line-height:1"><span style="color:#e5203a">PORTAL</span>WARS</div>
      <div style="font-family:Inter,system-ui,sans-serif;font-size:17px;color:#c9d1e3;max-width:280px;line-height:1.4">Recruit, win NIL wars, work the portal and call the plays.</div>
      <div style="margin-top:10px;background:#e5203a;border-radius:999px;padding:12px 26px;font-size:19px;letter-spacing:.06em">FREE ON THE APP STORE</div>
      <div style="font-family:Inter,system-ui,sans-serif;font-size:15px;color:#8b95ab">or play at playportalwars.com</div>`;
    document.body.appendChild(el);
  });
}

// Frames come from the browser's own screencast, each with its time; stretches marked hidden are cut.
async function record(ctx, p, name, scene) {
  const frames = [];
  let hidden = false;
  let caption = "";
  const cdp = await ctx.newCDPSession(p);
  cdp.on("Page.screencastFrame", ({ data, metadata, sessionId }) => {
    frames.push({ data, t: metadata.timestamp, hidden });
    cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
  });
  const nudge = async () => {
    await p.evaluate(() => (document.body.style.opacity = "0.999"));
    await wait(p, 100);
    await p.evaluate(() => (document.body.style.opacity = ""));
  };
  const cam = {
    caption: async (html) => {
      caption = html;
      await setCaption(p, html);
    },
    // Work done off camera (reloads, skipping ahead); the caption is put back afterwards.
    off: async (fn) => {
      hidden = true;
      await fn();
      if (caption) await setCaption(p, caption);
      await wait(p, 400);
      hidden = false;
      await nudge();
    },
  };
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: SIZE[0], maxHeight: SIZE[1] });
  await nudge();
  await scene(cam);
  await endCard(p);
  await wait(p, 2600);
  await nudge();
  await cdp.send("Page.stopScreencast");

  const dropped = (i) => frames[i].hidden || frames[i + 1]?.hidden;
  const kept = [];
  let clock = 0;
  frames.forEach((f, i) => {
    if (dropped(i)) return;
    let j = i + 1;
    while (j < frames.length && !frames[j].hidden && dropped(j)) j++;
    const end = j < frames.length ? frames[j].t : f.t + 0.5;
    kept.push({ f, at: clock });
    clock += end - f.t;
  });
  const dir = mkdtempSync(join(tmpdir(), "clip-"));
  let k = 0;
  for (let n = 0; n < Math.round(clock * 30); n++) {
    while (k + 1 < kept.length && kept[k + 1].at <= n / 30) k++;
    writeFileSync(join(dir, `${String(n).padStart(5, "0")}.jpg`), Buffer.from(kept[k].f.data, "base64"));
  }
  const [w, h] = SIZE;
  execFileSync("ffmpeg", [
    "-y", "-loglevel", "error",
    "-framerate", "30", "-i", join(dir, "%05d.jpg"),
    "-f", "lavfi", "-i", "anullsrc=channel_layout=stereo:sample_rate=48000",
    "-vf", `scale=${w}:${h}:force_original_aspect_ratio=decrease,pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2:color=0x0b101c,format=yuv420p`,
    "-c:v", "libx264", "-profile:v", "high", "-preset", "slow", "-crf", "18",
    "-c:a", "aac", "-b:a", "128k", "-shortest", "-movflags", "+faststart",
    `${out}/${name}.mp4`,
  ]);
  rmSync(dir, { recursive: true, force: true });
  console.log(name, `${clock.toFixed(1)}s`, `${out}/${name}.mp4`);
}

// Live-game calls the clips don't feature are made off camera, the usual way.
const routineCall = (p) => p.getByRole("button", { name: /^(Kick the extra point|Play it straight|Punt)/ }).first();
const fourthDown = (p) => p.getByRole("button", { name: /^Go for it/ }).first();

const CLIPS = {
  // A 4th-down call in a live game.
  "1-fourth-down": async (p, cam) => {
    await cam.off(async () => {
      await quickStart(p);
      await p.getByRole("navigation", { name: "Tabs" }).getByRole("link", { name: "Game", exact: true }).click();
      await wait(p, 900);
    });
    await cam.caption(`I made a college football GM game where ${red("you call the big plays")}`);
    await wait(p, 2200);
    await p.getByRole("button", { name: /^Play live$/i }).first().click();
    await wait(p, 600);
    await p.getByRole("button", { name: "4×" }).click().catch(() => {});
    await wait(p, 3500);
    // Skip ahead to the next 4th down that can be gone for.
    await cam.off(async () => {
      for (let i = 0; i < 12 && !(await fourthDown(p).isVisible().catch(() => false)); i++) {
        if (await routineCall(p).isVisible().catch(() => false)) await routineCall(p).click();
        else await p.getByRole("button", { name: /Skip to my next call/i }).click().catch(() => {});
        await wait(p, 700);
      }
      // Show the call itself: the buttons sit under the field.
      await fourthDown(p).evaluate((el) => scrollTo(0, el.getBoundingClientRect().top + scrollY - innerHeight * 0.55));
    });
    const title = (await p.locator("h2, h3").filter({ hasText: /^4th/ }).first().textContent().catch(() => "")) || "4th down";
    await cam.caption(`${title.trim()}.<br>${red("Go for it or punt?")}`);
    await wait(p, 3200);
    await fourthDown(p).click();
    await wait(p, 300);
    await glide(p, 0, 700);
    await p.getByRole("button", { name: "1×" }).click().catch(() => {});
    await cam.caption(`Would you have ${red("gone for it?")}`);
    await wait(p, 4500);
  },

  // An NIL bidding war on the recruiting board.
  "2-nil-war": async (p, cam) => {
    await cam.off(async () => {
      await quickStart(p);
      await resume(p, "/recruiting");
      const offered = p.getByRole("button", { name: "Offered", exact: true });
      await offered.click();
      await wait(p, 500);
      await offered.evaluate((el) => scrollTo(0, el.getBoundingClientRect().top + scrollY + 60));
      await wait(p, 600);
    });
    await cam.caption(`A rival school is trying to ${red("outbid me")} for my 5★ QB`);
    await wait(p, 3200);
    await cam.caption(`So I ${red("raised my NIL offer")}`);
    await wait(p, 1200);
    await p.getByRole("button", { name: /^Raise to/ }).first().click();
    await wait(p, 2400);
    await cam.caption(`Signing Day is in ${red("two weeks")}. Every school is bidding.`);
    await wait(p, 2200);
    await glide(p, (await p.evaluate(() => scrollY)) + 380, 1800);
    await wait(p, 1200);
  },

  // Starting a new dynasty: coach, program, schemes.
  "3-new-dynasty": async (p, cam) => {
    await cam.off(async () => {
      await p.goto(base + "/new", { waitUntil: "networkidle" });
      await wait(p, 1500);
    });
    await cam.caption(`Pick any program.<br>Build a ${red("dynasty")}.`);
    await wait(p, 1200);
    await p.getByPlaceholder("e.g. Coach Ray Dalton").pressSequentially("Coach Ray Dalton", { delay: 70 });
    await wait(p, 600);
    await p.getByRole("button", { name: /^Next/ }).click();
    await wait(p, 900);
    await cam.caption(`Blue blood or ${red("rebuild")}?`);
    await glide(p, 900, 2200);
    const program = p.locator("button[aria-pressed]").nth(13);
    await program.scrollIntoViewIfNeeded();
    await wait(p, 500);
    await program.click();
    await wait(p, 1200);
    await p.getByRole("button", { name: /^Next/ }).click();
    await wait(p, 700);
    await p.evaluate(() => scrollTo(0, 0));
    await cam.caption(`Pick your ${red("offense and defense")}`);
    await wait(p, 1400);
    await glide(p, 700, 1800);
    await p.getByRole("button", { name: /^Next/ }).click();
    await wait(p, 700);
    await p.evaluate(() => scrollTo(0, 0));
    await cam.caption(`Year 1. ${red("Let's go.")}`);
    await wait(p, 2200);
    await p.getByRole("button", { name: "Start dynasty" }).click();
    await wait(p, 2200);
    await p.getByRole("button", { name: /Hide guide/i }).click().catch(() => {});
    await wait(p, 1200);
  },

  // A whole week: a locker-room call, the game, the rankings.
  "4-one-week": async (p, cam) => {
    await cam.off(async () => {
      await quickStart(p);
      await wait(p, 600);
    });
    await cam.caption(`One week as a ${red("college football GM")}`);
    await wait(p, 2000);
    await cam.caption(`Monday: make the ${red("tough calls")}`);
    await glide(p, 120, 1400);
    await wait(p, 1200);
    await p.getByRole("navigation", { name: "Tabs" }).getByRole("link", { name: "Game", exact: true }).click();
    await wait(p, 900);
    await cam.caption(`Saturday: ${red("call the game")}`);
    await p.getByRole("button", { name: /^Play live$/i }).first().click();
    await wait(p, 500);
    await p.getByRole("button", { name: "4×" }).click().catch(() => {});
    for (const end = Date.now() + 6500; Date.now() < end; ) {
      if (await fourthDown(p).isVisible().catch(() => false)) await fourthDown(p).click().catch(() => {});
      if (await routineCall(p).isVisible().catch(() => false)) await routineCall(p).click().catch(() => {});
      await wait(p, 250);
    }
    await cam.off(async () => {
      await resume(p, "/rankings");
    });
    await cam.caption(`Sunday: ${red("check the rankings")}`);
    await wait(p, 2200);
    await glide(p, 420, 1600);
    await wait(p, 900);
  },
};

const browser = await chromium.launch();
for (const [name, scene] of Object.entries(CLIPS)) {
  if (only && !name.includes(only)) continue;
  const ctx = await browser.newContext(PHONE);
  const p = await ctx.newPage();
  await record(ctx, p, name, (cam) => scene(p, cam));
  await ctx.close();
}
await browser.close();
