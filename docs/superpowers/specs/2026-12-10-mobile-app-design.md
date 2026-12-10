# Portal Wars mobile app — design

Date: 2026-12-10. Status: ready for the owner's approval.

## Intent

Portal Wars is a single-player college football GM game, live at https://playportalwars.com (Next.js 16,
React 19, saves in the browser's localStorage). TikToks are about to send mostly phone traffic. The owner
wants two things the website can't give:

1. **A listing in the App Store** (and Google Play): to be findable there and to look legit.
2. **Push notifications that bring players back**, in the spirit of *"your recruit is about to visit
   another school."*

The owner chose (2026-12-10) to keep the game as it is: the world still only moves when the player sims a
week. Notifications are **nudges computed from the player's own save**, true about what will happen on
their next sim. They are not live events.

## Goals

- An iPhone app in the App Store and an Android app in Google Play, built from the same codebase as the
  website. A fix ships to web, iOS and Android from one change.
- The game ships inside the app and plays fully offline. Saves stay on the device, as they do on the web.
- Local notifications (scheduled on the phone, no server) chosen from the save. At most one a day.
  Tapping one opens the screen it's about.
- **Players can move their website dynasty into the app** (owner, 2026-12-10). See "Moving a save".
- **Anonymous counts** show whether notifications bring people back (owner, 2026-12-10). See "Counting".
- Passes Apple review. Guideline 4.2 rejects apps that are a website in a wrapper, so the app must feel
  native: bundled and offline, native notifications, haptics, no browser chrome.

## Non-goals

- Real-time recruiting, where the world moves on a clock while the app is closed (the owner's "option B").
  It may become an optional mode later if notifications prove they bring people back.
- Accounts, cloud saves, saves synced between devices, server-sent push.
- Charging money: no in-app purchases or ads in this version.
- A launch date. There's no deadline; quality over speed (owner, 2026-12-10).
- A native UI rewrite (React Native or Swift).
- Web push notifications for the website.

## Anti-goals (failure even if it works)

- **Spam.** More than one notification a day, or the same recruit nagging week after week. The
  simulation found the same alert would fire for one recruit 7 weeks running.
- **Lies.** A notification claiming something happened that didn't ("he visited Gulf Coast") when
  nothing happens until the player sims. Wording must describe the threat waiting in the next week.
- **The app and the website drift apart** into two games.
- **An app that's just the website in a frame**, which gets rejected or feels cheap.

## Constraints and findings

- **The code can be bundled.** Every page under `src/app` is static: no dynamic routes, cookies, server
  actions or `next/image` (faces are plain `<img>`). The only server code is the two waitlist route
  handlers, `src/app/api/waitlist/route.ts` (POST) and `src/app/api/waitlist/export/route.ts` (GET, reads
  `?key=`). Static export can't include either (they need the incoming request), so they stay on the
  website only.
- **Next config.** `next.config.ts` turns on `cacheComponents` and `partialPrefetching`. Static export
  (`output: "export"`, see `node_modules/next/dist/docs/01-app/02-guides/static-exports.md`) must work
  alongside these for the app build. The builder confirms this, or turns those options off for the app
  build only.
- **The email signup inside the app** (`src/components/GetUpdates.tsx`) fetches `/api/waitlist`. In the app
  it must post to `https://playportalwars.com/api/waitlist`, and that route must allow the app's origin
  (CORS: `capacitor://localhost` on iOS, `https://localhost` on Android, plus a preflight answer).
- **Saves.** Key `portal-wars-v3` in localStorage, schema `STATE_VERSION` 12. Inside the app,
  localStorage belongs to the app's web view and persists. See "left to the builder" on backing it up.
- **Owner setup.**
  - The owner has a Mac (needed for Xcode and iOS builds).
  - Apple Developer Program: $99 a year. Enrol as an individual. It doesn't need a business
    registration or EIN.
  - Google Play developer account: $25 one-time.
- **Content rules, unchanged.** Everything stays fictional: no real schools, players, or EA or NCAA
  branding. That applies to store screenshots and the listing too.

## Approaches considered

1. **Package the current game with Capacitor** — **picked.** The Next.js app is exported as static files
   and bundled into native iOS and Android shells. Capacitor plugins provide local notifications,
   haptics, the status bar and the splash screen. It keeps one codebase, works offline, and its native
   touches help with Apple 4.2. Trade-off: some native polish, such as gestures and transitions, stays
   web-grade.
2. **A thin shell that loads playportalwars.com.** Fastest to build, but needs internet and is the
   textbook Apple 4.2 rejection. Dropped.
3. **A React Native rewrite.** The most native feel, and the pure-TypeScript game logic in
   `src/lib/game` would carry over. But every screen gets rebuilt and two UIs need maintaining. Months of
   work before the game has proven itself. Dropped for now.

## Notifications

### What the analysis showed

A throwaway run played 4 programs (one per tier), 2 seasons each: 124 weeks. After every week it listed
what could be truthfully said from the save. 103 weeks had at least one candidate. Counts:

| Rule | Fired | Example (real output) |
|---|---|---|
| Recruit hasn't visited, rival closing in | 88 | ★★★★★ TE Nate Easley hasn't taken his official visit to you yet, and Lakeshore Lancers is closing in (55 to your 39). |
| Rival raised NIL offer | 61 | Lakeshore Lancers raised their offer for Nate Easley to 2.25M. Match it? |
| Starter injured | 28 | LB Hudson Ward is out (hand). |
| Offered recruit now leans to rival | 13 | ★★★★★ TE Nate Easley is leaning toward Lakeshore Lancers (27% you). |
| Playoff game next | 13 | Playoff game this week vs Metro Hawks. |
| Open decision (in-season scenario) | 54 total | Flip threat: ★★★★★ DT Gavin Ransom · Official visit request · Discipline · Playing time · Booster pledge |
| Signing Day this week | 8 | Signing Day is this week. 4 of your offers could still go either way. |
| Rivalry week | 8 | Rivalry week: Coastline Storm for the River Anvil. Bring it back. |
| Offseason | 17 total | Transfer portal open · job offer · juniors weighing the draft · players wanting out |

Players who barely recruit get far fewer recruiting alerts. Rivalry, playoff and offseason alerts carry
them.

### Rules, in priority order

Only the top one is sent:

1. **Open decision with a deadline**, from `scenarios.open`. Flip threat and official visit request rank
   first, then the others. Body example: "★★★★★ DT Gavin Ransom is being flipped by Prairie Bison. Decide
   before Saturday."
2. **Recruit slipping**: an offered prospect of 4★ or more whose `commitChance` crossed below 50% since
   the last notification.
3. **Rival closing in on an unvisited target**: 4★ or more, not visited, the rival's interest is at most
   10 below yours or anywhere above it (`them >= you - 10`), and the player can afford a visit. This is the owner's "about to visit another school" hook,
   worded truthfully.
4. **Outbid**: a rival raised its NIL offer on someone you offered (new `recruiting.log` lines since the
   last sim).
5. **Signing Day is this week** (`recruiting.week === recruiting.weeks`).
6. **Rivalry week / playoff game next.**
7. **Offseason**:
   - fired, or a job offer;
   - portal open (headline transfer);
   - players wanting out;
   - juniors weighing the draft.

Starter injuries are not notifications. They are shown in the app instead.

### Behaviour (my calls, open to change)

- **When.** Each time the app goes to the background, and after each sim: compute the single best
  notification, cancel any pending one, and schedule this one about 20 hours later.
  - If that lands in quiet hours (9pm–9am local), move it to 9am.
  - Nothing qualifies: send nothing. No filler like "come back and play."
- **No repeats.**
  - A key of rule + target (for example `visit:prospect-123`) is sent at most once.
  - It can fire again only if things get worse: for slipping, the chance drops another 15 points; for
    outbid, the rival's offer rises again.
  - The sent keys live alongside the save on the device.
- **Tapping a notification opens the screen it's about:** Recruiting, the scenario card on Home, the
  Portal, the Coach page.
- **Permission.** Ask after the player's first simmed week, with one line of why. Never at launch. If
  they say no, the game is unchanged.
- **Settings.** A toggle in the More sheet to turn notifications off.
- **Fix found along the way.** Trophy names already start with "The", so the copy must not add another
  ("for the The River Anvil").

## Moving a save (website → app)

- On the website, the More sheet gets **"Move to app."** It uploads the current save to
  `POST /api/transfer` on playportalwars.com, which stores it in the existing Upstash Redis under a
  random 6-character code (no look-alike characters such as 0/O or 1/I) for 24 hours, and shows the code.
- In the app, the title screen and the More sheet get **"Bring a save from the website."** You type the
  code, and the app calls `GET /api/transfer/<code>`. The save is validated the same way a backup restore
  is (`importSave`), including version upgrades. You confirm before it replaces the dynasty in the app.
  Each code works once and is deleted after use.
- Rate-limit both endpoints the same way the waitlist is (per IP per hour). Saves are game data only, with
  no personal information.
- **Backup and restore inside the app.** The website's file download doesn't work in the iOS web view. In
  the app, "Save backup" goes through the share sheet (the Filesystem and Share plugins), and restore
  uses the system file picker.

## Counting (anonymous)

- The app sends tiny events to `POST /api/app-event` on playportalwars.com:
  - `app_open`;
  - `notification_scheduled` and `notification_tapped`, each with the rule name (for example
    `recruit:slipping`);
  - `save_moved`.
- No device ID, no email, nothing tied to a person. The route turns each event into a Vercel custom
  metric (`metric()` from `@vercel/functions`, as the waitlist already does), so the owner reads tap rate
  by rule in Vercel Observability.
- If the phone is offline, events are dropped. No queue.
- **Store privacy labels:** "Usage data, used for analytics, not linked to you, not used for tracking."
  The privacy page says the same.

## App shell

- **Name and icon.** "Portal Wars", with the existing PW icon (`src/app/icon.png` style, at store
  sizes). The splash screen matches the dark `#0b101c` theme.
- **Feel.** Haptics on key moments: sim result, signing, touchdown in live play. Status bar styled dark.
  Safe areas respected (the layout already uses `viewport-fit=cover`).
- **No browser behaviour.** No pinch-zoom, no link previews. Outside links open in the system browser.
- **What's in it.** The website's footer "Get updates" email signup stays in the app.
- **Store listing.**
  - Fictional-only screenshots, made with the existing Playwright recording setup.
  - Description from the TikTok and posting-guide copy.
  - Category Games / Sports. Free.
  - Privacy label: no data collected, apart from an email the player chooses to enter.
- **Privacy policy URL.** Both stores require one, so a simple page at playportalwars.com/privacy is in
  scope.

## Release decisions (my calls)

- **One codebase, normal store updates.** A game fix is one code change. Web gets it at once; the apps
  get it in the next store release after review. No over-the-air update system in this version.
- **Bundle ID** `com.playportalwars.app` on both stores. It can't be changed after the first upload.
  Check that the name "Portal Wars" is free on both stores before creating the listings. The fallback
  is "Portal Wars: College GM".
- **Who builds.** Development happens in this repo. iOS builds, signing and uploads run on the owner's
  Mac in Xcode, from a written step-by-step runbook. No cloud CI in this version.
- **iPhone first** (owner, 2026-12-10). The iOS app releases as soon as Apple approves it. Android
  follows after Google's test period; the owner is happy to wait.
- **Seller name.** The Apple account is an individual account in the owner's legal name, which shows as
  the seller. The owner is fine with this for now.
- **Google Play's closed-test rule.** New individual Play accounts must run a closed test with at least
  12 testers for 14 days before going to production. Start that test as soon as the Android build
  works, so the 14 days run alongside iOS review.

## Left to the builder

- Exact Capacitor version and plugins:
  - `@capacitor/local-notifications`
  - `@capacitor/haptics`
  - `@capacitor/status-bar`
  - `@capacitor/splash-screen`
  - `@capacitor/app` (background and resume events)
- How the app build differs from the web build, for example a separate build script with
  `output: "export"` that leaves out `src/app/api`.
- Checking that a large late-game save fits Upstash's request size limit (compress it if needed).
- Whether to mirror the save into Capacitor Preferences as a backup against web-view storage being
  cleared. Recommended.
- Where the notification rules live. Recommended: a pure, tested module `src/lib/game/notify.ts`,
  `pickNotification(state, sentKeys)`, so it's unit-tested like the rest of the game logic. The analysis
  script at `/tmp/claude-0/s/828476404862/scratchpad/zz-notify-scenarios.test.ts` is a starting point.
- Splitting the work into shippable steps. Suggested order:
  1. Static export plus the Capacitor shell, running on the iOS simulator.
  2. Notification rules (tested).
  3. Scheduling and deep links.
  4. Polish: haptics, splash screen, settings toggle.
  5. Move-to-app transfer, in-app backup, anonymous counts.
  6. Store assets and the privacy page, then TestFlight → App Store. Start the Play closed test
     (12 testers, 14 days) → Play production.
