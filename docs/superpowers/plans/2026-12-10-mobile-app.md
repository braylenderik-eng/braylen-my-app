# Portal Wars Mobile App Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship the existing Portal Wars game as an iPhone and Android app with daily local notifications chosen from the save, a website→app save transfer, and anonymous counts.

**Architecture:** One codebase. The Next.js app is exported to static files (`out/`) by an app-only build and wrapped by Capacitor in native iOS/Android projects. Notification rules are a pure, tested module in `src/lib/game/`. Native-only behaviour sits behind a small `src/lib/native.ts` bridge, so the website is unchanged. Server pieces (waitlist, save transfer, app events) stay on playportalwars.com as route handlers, which the app calls by absolute URL with CORS.

**Tech Stack:** Next.js 16.4.5 (App Router), React 19.3, TypeScript, Tailwind v4, Vitest + Testing Library, Upstash Redis, `@vercel/functions` `metric()`, Capacitor (`@capacitor/core`, `cli`, `ios`, `android`, `local-notifications`, `haptics`, `status-bar`, `splash-screen`, `app`, `preferences`, `filesystem`, `share`, `browser`).

**Spec:** `docs/superpowers/specs/2026-12-10-mobile-app-design.md`. The analysis behind the notification rules is in `docs/superpowers/specs/2026-12-10-mobile-app/`.

## Global Constraints

- Read the relevant guide in `node_modules/next/dist/docs/` before writing Next-specific code (AGENTS.md). Static export: `01-app/02-guides/static-exports.md`. Route handlers: `01-app/03-api-reference/03-file-conventions/route.md`.
- Everything is fictional: no real schools, players, or EA/NCAA branding, including in store copy and screenshots.
- Bundle ID `com.playportalwars.app`. App name "Portal Wars" (fallback "Portal Wars: College GM").
- Site origin `https://playportalwars.com`. App origins for CORS: `capacitor://localhost` (iOS) and `https://localhost` (Android).
- Saves: localStorage key `portal-wars-v3`; validated only through `importSave` / `tryLoadState` in `src/lib/game/state.ts`.
- Notifications:
  - At most one pending at any time, scheduled ~20 hours after the trigger.
  - Never between 21:00 and 09:00 local time.
  - Nothing qualifies → nothing scheduled.
  - Permission is asked after the first simmed week, never at launch.
  - Starter injuries are never notifications.
- Transfer codes:
  - 6 characters from `ABCDEFGHJKMNPQRSTUVWXYZ23456789`.
  - Single use, 24-hour expiry, rate-limited per IP per hour like the waitlist (5 per hour).
- Counts carry no device ID, email or person-linked data. Event names and rule names come from a fixed allow-list.
- The website's behaviour doesn't change, apart from the new "Move to app" item and the `/privacy` page.
- Every task ends with `npm run typecheck`, `npm run lint`, and `npm test` all green, and a commit. Commit as the repo's configured author.

## Review Focus

1. **The website is newer than the app.** A transferred save whose `version` is above the app's `STATE_VERSION` must give a clear "Update the app to load this save" message, not a generic failure. Pinned in Task 5.
2. **Saves with no recruiting board.** `recruiting: null`, offseason, a fired coach, or a finished season must give either an offseason notice or `null`, never a crash. Pinned in Task 1.
3. **Quiet-hours edges.**
   - A trigger at exactly 21:00 or 08:59 → 09:00.
   - A trigger at 23:30 → 09:00 the next day.
   - A 20-hour offset that lands at 09:00 exactly stays at 09:00.

   Pinned in Task 2.
4. **Messy code entry.** Lowercase, spaces, or a dash in a typed transfer code (`k7m-2qp`) must still work. A used or expired code says "That code has expired or was already used." Pinned in Task 4.
5. **Offline or denied.** Notification permission denied, or no network in the app (signup, transfer, counts), must leave the game playable with a calm message; counts fail silently. Pinned in Tasks 5, 6 and 7.

---

### Task 1: Notification rules (pure)

**Files:**
- Create: `src/lib/game/notify.ts`
- Test: `src/lib/game/__tests__/notify.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export type NoticeRule =
    | "decision:flip" | "decision:visit" | "decision:other"
    | "recruit:slipping" | "recruit:visit" | "recruit:outbid" | "recruit:signingDay"
    | "game:rivalry" | "game:playoff"
    | "career:fired" | "career:offer" | "portal:open" | "portal:departures" | "draft:declare";
  export type Screen = "/" | "/recruiting" | "/sim" | "/portal" | "/coach";
  export interface Notice { key: string; rule: NoticeRule; title: string; body: string; screen: Screen; level: number }
  export type SentLog = Record<string, number>; // key → level when sent
  export const RULE_ORDER: NoticeRule[]; // priority order exactly as listed in NoticeRule above
  export function candidates(s: GameState): Notice[];       // every qualifying notice, in RULE_ORDER
  export function pickNotification(s: GameState, sent: SentLog): Notice | null;
  export function markSent(sent: SentLog, n: Notice): SentLog;
  ```

**Rules** (from the spec; `level` lets a key fire again only when things get worse):

| Rule | When | key | level | Fires again when | screen |
|---|---|---|---|---|---|
| `decision:flip`, `decision:visit`, `decision:other` | each `scenarios.open` item | `decision:<scenario.id>` | 0 | never | `/` |
| `recruit:slipping` | offered, open, stars ≥ 4, `commitChance < 0.5` | `slip:<id>` | `100 - round(chance*100)` | level ≥ sent + 15 | `/recruiting` |
| `recruit:visit` | open, stars ≥ 4, `!visited`, `them >= you - 10`, `points >= VISIT_COST`; first match only | `visit:<id>` | 0 | never | `/recruiting` |
| `recruit:outbid` | offered, open, `rivalOffer > offerAmt` | `outbid:<id>` | `rivalOffer` | level > sent | `/recruiting` |
| `recruit:signingDay` | `recruiting.week === recruiting.weeks`, `!signed` | `signing:<season>` | 0 | never | `/recruiting` |
| `game:rivalry` | next user fixture (week ≤ `FINAL_WEEK`) is against the rival | `rivalry:<season>` | 0 | never | `/sim` |
| `game:playoff` | `isPlayoffs(s)` and a user fixture exists | `playoff:<season>:<week>` | 0 | never | `/sim` |
| `career:fired`, `career:offer` | `career.status === "fired"` / `career.offers.length` | `fired:<season>`, `offer:<season>:<team>` | 0 | never | `/coach` |
| `portal:open`, `portal:departures`, `draft:declare` | `offseason` set: `pool.length`; departures with `call === null`; `declarations?.length` | `<rule>:<season>` | 0 | never | `/portal` |

Copy is short, like the spec's examples. Trophy names already start with "The": write `for ${trophy}`, never "for the".

- [ ] **Step 1: Write the failing tests**

  Build states with `createDynasty(coach, team, seed)` and plain object spreads on `recruiting` / `scenarios` / `offseason` / `career`. Cover:
  - `pickNotification returns the open flip decision before an outbid alert`: a state with both. Expect `rule === "decision:flip"`, `screen === "/"`.
  - `slipping fires once, then again only after a 15-point drop`: chance 45% → notice. `markSent`, still 45% → `null` (or the next rule). Chance 29% → notice again.
  - `outbid fires again only when the rival raises again`.
  - `rivalry copy never says "the The"`: `expect(n.body).not.toMatch(/the The/)`.
  - `no recruiting board, offseason, fired coach, season over never throws` (Review Focus 2): `recruiting: null` with `offseason` set → `portal:open`. A fresh state with nothing qualifying → `null`.
  - `starter injuries are never notices`: a state with an injured starter and nothing else → `null`.

- [ ] **Step 2: Run, expect failure**

  Run: `npx vitest run src/lib/game/__tests__/notify.test.ts`. Expected: FAIL, cannot find module `../notify`.

- [ ] **Step 3: Implement `notify.ts`**

  Reuse `Rec.commitChance`, `Rec.VISIT_COST`, `currentUserFixture`, `isPlayoffs`, `L.rivalryOf`, and `FINAL_WEEK` from `../data` (not `../state`). `pickNotification` = the first of `candidates(s)` that is unsent or meets its "fires again" rule.

- [ ] **Step 4: Run, expect pass**

  Run: `npx vitest run src/lib/game/__tests__/notify.test.ts`. Expected: PASS.

- [ ] **Step 5: Commit**

  `git add src/lib/game/notify.ts src/lib/game/__tests__/notify.test.ts && git commit -m "Notification rules chosen from the save"`

### Task 2: When to send (pure)

**Files:**
- Create: `src/lib/notifyTime.ts`
- Test: `src/lib/__tests__/notifyTime.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export const DELAY_HOURS = 20;
  export const QUIET_START = 21; // local hour
  export const QUIET_END = 9;
  export function sendAt(from: Date): Date;
  ```
  `sendAt` adds `DELAY_HOURS`. If the result's local hour is ≥ 21 or < 9, it moves to 09:00:00 local on the next morning.

- [ ] **Step 1: Write failing tests**

  Run them with `process.env.TZ = "America/Chicago"` set in the test file.

  | Trigger | Delay lands at | `sendAt` returns |
  |---|---|---|
  | 2026-12-10 10:00 | 06:00 on the 11th | 09:00 on the 11th |
  | 15:00 | 11:00 next day | 11:00 next day |
  | 01:00 | 21:00 | 09:00 the day after |
  | 13:00 | 09:00 next day | 09:00 next day (unchanged) |
  | 03:30 | 23:30 | 09:00 next day |

- [ ] **Step 2: Run, expect fail.** `npx vitest run src/lib/__tests__/notifyTime.test.ts`
- [ ] **Step 3: Implement `sendAt`.**
- [ ] **Step 4: Run, expect pass.**
- [ ] **Step 5: Commit** `"Notification send time with quiet hours"`

### Task 3: App build and Capacitor shell

**Files:**
- Create: `src/lib/native.ts`
- Create: `scripts/build-app.mjs`
- Create: `capacitor.config.ts`
- Create: `docs/app/RUNBOOK.md`
- Modify: `next.config.ts`
- Modify: `package.json` (scripts `build:app`, `cap:sync`; Capacitor deps)
- Modify: `.gitignore` (`out/`)
- Generated: `android/` (committed). `ios/` is generated on the Mac per the runbook and committed from there.
- Test: `src/lib/__tests__/native.test.ts`

**Interfaces:**
- Produces:
  ```ts
  // src/lib/native.ts
  export const SITE_ORIGIN = "https://playportalwars.com";
  export function isNativeApp(): boolean;        // Capacitor.isNativePlatform(), false on the server
  export function apiUrl(path: `/api/${string}`): string; // native: SITE_ORIGIN + path; web: path
  ```
  - `npm run build:app` writes the static site to `out/`.
  - `npm run cap:sync` runs `build:app` then `npx cap sync`.

- [ ] **Step 1: Write failing test `apiUrl`**

  With `@capacitor/core` mocked to native → `apiUrl("/api/waitlist") === "https://playportalwars.com/api/waitlist"`; to web → `"/api/waitlist"`.

- [ ] **Step 2: Run, expect fail.**

- [ ] **Step 3: Install and write `native.ts`**

  Install `@capacitor/core @capacitor/cli @capacitor/android @capacitor/ios` (current major, exact versions pinned by npm) and write `native.ts`.

- [ ] **Step 4: App-only static export**

  - `next.config.ts`: when `process.env.BUILD_TARGET === "app"`, set `output: "export"` and `images: { unoptimized: true }`.
  - If `cacheComponents` or `partialPrefetching` break the export, turn them off for that target only. Note which one in the runbook.
  - `scripts/build-app.mjs`:
    1. Rename `src/app/api` → `src/app/_api` (a private folder, so it isn't routed).
    2. Run `next build` with `BUILD_TARGET=app`.
    3. Always rename it back in `finally`.

- [ ] **Step 5: Verify**

  - Run `npm run build:app`. Expected: it exits 0, `out/index.html` exists, and there's no `out/api`.
  - Run `git status`. `src/app/api` must still exist.
  - Run `npm run build`. The web build is unchanged and passes.

- [ ] **Step 6: Capacitor config and Android project**

  - `capacitor.config.ts`: `appId: "com.playportalwars.app"`, `appName: "Portal Wars"`, `webDir: "out"`.
  - Run `npx cap add android`, then `npm run cap:sync`. Expected: `android/app/src/main/assets/public/index.html` exists.

- [ ] **Step 7: Write `docs/app/RUNBOOK.md` (Mac section 1)**

  Owner steps on the Mac:
  1. Install Xcode and CocoaPods.
  2. `git pull`, `npm ci`, `npx cap add ios`, `npm run cap:sync`, `npx cap open ios`.
  3. Run on an iPhone simulator.
  4. Commit `ios/`.

- [ ] **Step 8: Run the checks, then commit**

  Run typecheck, lint and test, then commit: `"App build: static export wrapped by Capacitor"`.

### Task 4: Save transfer server

**Files:**
- Create: `src/lib/transfer.ts`
- Create: `src/lib/cors.ts`
- Create: `src/app/api/transfer/route.ts` (POST, OPTIONS)
- Create: `src/app/api/transfer/[code]/route.ts` (GET, OPTIONS)
- Modify: `src/lib/waitlistRedis.ts` (add `transferStore(r)`)
- Modify: `src/app/api/waitlist/route.ts` (CORS + OPTIONS)
- Test: `src/lib/__tests__/transfer.test.ts`
- Test: `src/lib/__tests__/cors.test.ts`

**Interfaces:**
- Produces:
  ```ts
  // transfer.ts
  export const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  export const CODE_TTL_SECONDS = 24 * 60 * 60;
  export const MAX_SAVE_BYTES = 900_000; // under Upstash's 1 MB request cap
  export interface TransferStore { put(code: string, save: string, ttl: number): Promise<boolean>; take(code: string): Promise<string | null>; hit(key: string): Promise<number> }
  export function makeCode(rand: () => number): string;
  export function normalizeCode(input: string): string | null; // uppercase, strip spaces/dashes, validate
  export type PutResult = { ok: true; code: string } | { ok: false; status: "invalid" | "too-big" | "slow-down" };
  export type TakeResult = { ok: true; save: string } | { ok: false; status: "invalid" | "gone" | "slow-down" };
  export function putSave(store: TransferStore, body: unknown, ip: string, rand?: () => number): Promise<PutResult>;
  export function takeSave(store: TransferStore, code: string, ip: string): Promise<TakeResult>;
  // cors.ts
  export const APP_ORIGINS = ["capacitor://localhost", "https://localhost"];
  export function corsHeaders(origin: string | null): Record<string, string>; // empty unless origin is allowed
  ```
- Redis implementation details:
  - `put` uses `set(key, save, { nx: true, ex: ttl })` under key `transfer:<code>`. On a code collision it retries with a new code, up to 5 times.
  - `take` uses `getdel`.
  - `hit` reuses the waitlist's incr+expire pattern with key `transfer:tries:<ip>`.
- HTTP:
  - POST `{ save }` → 200 `{ code }`, 400, 413 or 429.
  - GET → 200 `{ save }`, 400, 404 `{ status: "gone" }` or 429.
  - Both → 503 when there's no Redis.
  - Every response carries `corsHeaders`. OPTIONS → 204.
  - `metric("transfer", 1, { step: "put" | "take", result })`.

- [ ] **Step 1: Write failing tests**

  Use an in-memory `TransferStore`.
  - Round trip: put → take returns the same save.
  - A second take → `gone`.
  - `normalizeCode(" k7m-2qp ") === "K7M2QP"`. `normalizeCode("K7M2Q0")` → `null` (0 isn't in the alphabet). (Review Focus 4)
  - A save over `MAX_SAVE_BYTES` → `too-big`.
  - A non-string or non-JSON `save` → `invalid`.
  - The 6th try in an hour → `slow-down`.
  - `corsHeaders`:
    - For `capacitor://localhost` it includes `Access-Control-Allow-Origin: capacitor://localhost`.
    - For `https://evil.example` → `{}`.

- [ ] **Step 2: Run, expect fail.**
- [ ] **Step 3: Implement `transfer.ts` and `cors.ts`.**
- [ ] **Step 4: Run, expect pass.**

- [ ] **Step 5: Routes**

  - Write the routes: thin, like `src/app/api/waitlist/route.ts`.
  - Add CORS and OPTIONS to the waitlist route.

- [ ] **Step 6: Check, then commit**

  Run typecheck, lint and test, then commit: `"Save transfer codes and CORS for the app"`.

### Task 5: Move to app (web) and Bring a save (app)

**Files:**
- Create: `src/components/MoveToApp.tsx`
- Create: `src/components/BringSave.tsx`
- Modify: `src/components/TabBar.tsx` (More sheet items)
- Modify: `src/components/AppShell.tsx` (dialogs, title screen button in app)
- Modify: `src/components/GetUpdates.tsx` (`fetch(apiUrl("/api/waitlist"))`)
- Modify: `src/lib/game/state.ts`: add `export function saveVersion(raw: string): number | null`, which reads `version` from a raw save or backup file.
- Test: `src/app/__tests__/transfer.test.tsx`

**Interfaces:**
- Consumes:
  - `apiUrl` and `isNativeApp` (Task 3)
  - the HTTP contract (Task 4)
  - `importSave`, `exportSave`, `STATE_VERSION`, `saveVersion`
- UI copy (exact):
  - Web, More sheet item: "Move to app". It's only shown when `!isNativeApp()` and there's a save.
    - Dialog: "Your code: K7M2QP. Open Portal Wars on your phone, tap Bring a save from the website, and type it in. It works once, for 24 hours."
  - App, title screen and More sheet: "Bring a save from the website".
    - Input labelled "Transfer code".
    - Confirm: "Replace your current dynasty with {Team}, Season {n}?"
  - Errors:
    - "That code has expired or was already used."
    - "Check the code and try again."
    - "Too many tries. Give it a few minutes."
    - "No connection. Try again when you're online."
    - Newer save (Review Focus 1): "This save is from a newer version. Update the app from the App Store, then try again."
- A restore dispatches `{ type: "save/import", state }`, as `SaveBackup` does.

- [ ] **Step 1: Write failing tests**

  Mock `fetch` and `@capacitor/core`.
  - Web shows the code from a 200 response.
  - App: a typed lowercase code fetches `/api/transfer/K7M2QP` (absolute URL) and shows the confirm. Confirming dispatches the import.
  - 404 → the expired copy.
  - A save with `version: STATE_VERSION + 1` → the newer-version copy.
  - `fetch` rejects → the no-connection copy. (Review Focus 5)

- [ ] **Step 2: Run, expect fail.**
- [ ] **Step 3: Implement the components, `saveVersion`, and the wiring.**
- [ ] **Step 4: Run, expect pass.**
- [ ] **Step 5: Browser check**

  Run `npm run dev` with Playwright: the More sheet shows "Move to app" on web.

- [ ] **Step 6: Commit** `"Move a website save into the app with a code"`

### Task 6: Anonymous counts

**Files:**
- Create: `src/lib/appEvents.ts`
- Create: `src/app/api/app-event/route.ts` (POST, OPTIONS)
- Modify: `src/components/GameProvider.tsx` (`app_open` on load and resume)
- Modify: `BringSave.tsx` (`save_moved`)
- Test: `src/lib/__tests__/appEvents.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export const EVENTS = ["app_open", "notification_scheduled", "notification_tapped", "save_moved"] as const;
  export type AppEvent = (typeof EVENTS)[number];
  // NoticeRule comes from Task 1.
  export function parseEvent(body: unknown): { name: AppEvent; rule?: NoticeRule } | null; // allow-list only
  export function track(name: AppEvent, rule?: NoticeRule): void; // native only; fire-and-forget; never throws
  ```
  The route calls `parseEvent`, then `metric("app.event", 1, { name, rule: rule ?? "none" })` → 204. Invalid → 400. CORS from Task 4.

- [ ] **Step 1: Write failing tests**
  - `parseEvent({ name: "notification_tapped", rule: "recruit:slipping" })` is valid.
  - An unknown name or rule → `null`.
  - Extra fields are dropped.
  - `track` with a rejecting `fetch` doesn't throw. (Review Focus 5)
  - On web, `track` makes no `fetch`.
- [ ] **Step 2: Run, expect fail.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run, expect pass.**
- [ ] **Step 5: Commit** `"Anonymous app counts"`

### Task 7: Scheduling, permission, deep links, settings

**Files:**
- Create: `src/lib/notifications.ts`
- Create: `src/components/NotifyPrompt.tsx`
- Modify: `src/components/GameProvider.tsx` (schedule on change and on app pause)
- Modify: `src/components/TabBar.tsx` (toggle)
- Modify: `src/components/AppShell.tsx` (prompt and tap handler)
- Test: `src/lib/__tests__/notifications.test.ts`
- Test: `src/app/__tests__/notifyprompt.test.tsx`

**Interfaces:**
- Consumes:
  - `pickNotification` and `markSent` (Task 1)
  - `sendAt` (Task 2)
  - `isNativeApp` (Task 3)
  - `track` (Task 6)
- Produces:
  ```ts
  export const SENT_KEY = "portal-wars-notify-sent";   // SentLog JSON in localStorage
  export const OFF_KEY = "portal-wars-notify-off";     // "1" when the player turned them off
  export const NOTICE_ID = 1;                          // the single pending notification's id
  export async function reschedule(s: GameState, now?: Date): Promise<Notice | null>;
  export function onNoticeTap(go: (screen: Screen) => void): () => void; // returns unsubscribe
  export function notificationsOff(): boolean; export function setNotificationsOff(off: boolean): void;
  ```
  `reschedule` behaviour:
  - Does nothing on web, when the player turned notifications off, or without permission.
  - Otherwise: cancel `NOTICE_ID`, pick a notice, schedule it at `sendAt(now)` with `extra: { screen, key, rule }`, then `markSent`.
  - When it schedules: `track("notification_scheduled", rule)` (Task 6).
  - On tap: `track("notification_tapped", rule)`.
- When it runs:
  - When the state's week or season changes.
  - On `App` `pause` (from `@capacitor/app`).
- Prompt:
  - `NotifyPrompt` shows once, in the app only, after the first `sim/week` of the dynasty.
  - Copy: "Want a heads-up when a recruit is slipping or a rival makes a move? One notification a day, at most." Buttons "Turn on" / "Not now".
  - "Not now" is remembered.
- More sheet toggle (app only): "Notifications: On" / "Notifications: Off".

- [ ] **Step 1: Write failing tests**

  Mock `@capacitor/local-notifications` and `@capacitor/core`.
  - `reschedule` cancels then schedules exactly one notification at `sendAt(now)`, with the notice body.
  - A notice that's already sent isn't scheduled twice.
  - Off → nothing scheduled.
  - Permission `denied` → nothing scheduled and no throw. (Review Focus 5)
  - Web → no plugin calls.
  - Prompt: hidden before the first sim; shown after; "Not now" hides it for good.

- [ ] **Step 2: Run, expect fail.**
- [ ] **Step 3: Implement.** Install `@capacitor/local-notifications @capacitor/app`.
- [ ] **Step 4: Run, expect pass.**
- [ ] **Step 5: Commit** `"Daily notification scheduling, permission prompt and deep links"`

### Task 8: Native feel and in-app backup

**Files:**
- Modify: `src/lib/native.ts`
  ```ts
  haptic(kind: "light" | "success"): void; // no-op on web
  openExternal(url: string): void;
  shareFile(name: string, text: string): Promise<void>;
  ```
- Modify: `src/components/SaveBackup.tsx` (native → `shareFile`)
- Modify: `src/components/GameProvider.tsx` (mirror the save to `@capacitor/preferences` key `portal-wars-v3`, and read it back when localStorage is empty)
- Modify: `src/app/layout.tsx` (status bar and splash init through a client effect; in the app only, add `user-scalable=no`)
- Modify: call sites for haptics:
  - the sim result (`success`)
  - Signing Day signees (`success`)
  - a live-game touchdown (`light`)
- Test: `src/lib/__tests__/native.test.ts` (extend)
- Test: `src/app/__tests__/saves.test.tsx` (extend)

- [ ] **Step 1: Write failing tests**
  - `haptic` makes no plugin call on web and calls `Haptics.notification` / `impact` natively.
  - Native backup calls `Filesystem.writeFile` then `Share.share`, with the same file name the web download uses.
  - With localStorage empty and Preferences holding a save, the provider loads it.
- [ ] **Step 2: Run, expect fail.**
- [ ] **Step 3: Implement.** Install the haptics, status-bar, splash-screen, preferences, filesystem, share and browser plugins. Splash and status-bar background `#0b101c`. Outside links (the feedback link, any `target="_blank"`) go through `openExternal` in the app.
- [ ] **Step 4: Run, expect pass.**
- [ ] **Step 5: App icon and splash images**

  - Render a 1024×1024 PW icon (the same design as `src/app/icon.png`: red P, white W, gold lace on `#0b101c`) to `resources/icon.png`, plus a 2732×2732 `resources/splash.png`.
  - Generate the native sizes with `npx @capacitor/assets generate`. Look at the outputs.

- [ ] **Step 6: Device check**

  `npm run cap:sync`, then run on the Android emulator if one is available. Otherwise this check goes in the runbook's Mac steps.

- [ ] **Step 7: Commit** `"Native touches, icons and in-app backup"`

### Task 9: Privacy page, store assets, release runbook

**Files:**
- Create: `src/app/privacy/page.tsx`
- Create: `scripts/store-screenshots.mjs`
- Create: `docs/app/STORE-LISTING.md`
- Modify: `docs/app/RUNBOOK.md`
- Modify: `README.md` (new "## Mobile app" section)
- Test: `src/app/__tests__/privacy.test.tsx`

- [ ] **Step 1: Write a failing test**

  `/privacy` renders the heading "Privacy". It states:
  - saves stay on your device;
  - an email is kept only if you enter one;
  - the app sends anonymous usage counts not linked to you;
  - transfer codes expire after 24 hours.

- [ ] **Step 2: Run, expect fail.**
- [ ] **Step 3: Implement the page.**
- [ ] **Step 4: Run, expect pass.**

- [ ] **Step 5: Screenshots**

  - `scripts/store-screenshots.mjs` reuses the Playwright approach from the TikTok recordings (iPhone 14 Pro Max profile, tab-bar navigation, fictional saves).
  - It writes 6.7-inch iPhone and Android phone screenshots to `docs/app/screenshots/`: Home, a live game, Recruiting with a bidding war, the Portal, Rankings.
  - Run it and look at every image.

- [ ] **Step 6: `STORE-LISTING.md`**

  - Name, subtitle ("College football GM"), description (from the TikTok and posting-guide voice), keywords.
  - Category Games / Sports. Free.
  - Privacy answers: usage data, analytics, not linked, no tracking.
  - Support URL `https://playportalwars.com`, privacy URL `https://playportalwars.com/privacy`.

- [ ] **Step 7: `RUNBOOK.md` release sections**
  - Apple Developer enrolment (individual, $99/yr).
  - App Store Connect app record with bundle ID `com.playportalwars.app`. Check the name; fallback "Portal Wars: College GM".
  - Signing in Xcode, then Archive → TestFlight → submit.
  - Google Play account ($25), app record, and a closed test with 12 testers for 14 days, started as soon as the Android build runs. Then production.
  - How to ship an update: bump the version in Xcode and `android/app/build.gradle`, `npm run cap:sync`, archive.

- [ ] **Step 8: Commit and push** `"Privacy page, store listing and release runbook"`. Verify `/privacy` is live on https://playportalwars.com.
