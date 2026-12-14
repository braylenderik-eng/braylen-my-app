# Portal Wars app: runbook

The iPhone and Android apps are the same game as the website, packaged with
[Capacitor](https://capacitorjs.com). `npm run build:app` writes a static copy of the
game to `out/`, and Capacitor wraps it. The app calls the live site
(https://playportalwars.com) for its few server features (updates sign-up, moving a save,
anonymous counts).

## How the app build differs from the website

- `BUILD_TARGET=app` turns on Next's static export (`output: "export"`), plain images and
  trailing-slash pages (`/recruiting/index.html`).
- **Cache Components and Partial Prefetching are off for the app.** Cache Components turns
  on Partial Prerendering, which a static export can't use. The website keeps both.
- `scripts/build-app.mjs` moves `src/app/api` and `src/app/manifest.ts` aside during the
  build (they need a server) and always puts them back. If a build is killed halfway and
  you see `src/app/_api` or `src/app/_manifest.ts`, rename them back before anything else.

## 1. First run on the Mac (iPhone simulator)

You need **Node 24 or newer** and **Xcode**. The iOS project (`ios/`) is already in the repo, and it
uses Swift Package Manager, so there's no CocoaPods to install.

1. Open **Xcode** once and accept the license. If it offers to install extra components (iOS
   platform / simulator), say yes and let it finish.
2. Open **Terminal** (press ⌘-Space, type Terminal, press Return) and check Node:

   ```bash
   node -v
   ```

   It should say v24 or higher. If it says "command not found", quit and reopen Terminal.

3. Download the code (only the first time). This makes a `braylen-my-app` folder in your home folder:

   ```bash
   git clone https://github.com/braylenderik-eng/braylen-my-app.git
   ```

   If a box pops up asking to install "command line developer tools", click **Install**, wait, then run it again.
   Later on, get the newest code with `git pull` from inside the folder instead.

4. Go into the folder, install, build the app and open it in Xcode:

   ```bash
   cd ~/braylen-my-app
   ```

   ```bash
   npm ci
   ```

   ```bash
   npm run cap:sync
   ```

   ```bash
   npx cap open ios
   ```

5. Xcode opens. The first time, it spends a minute or two "Resolving packages" (bottom of the left panel); wait for it. Pick an iPhone simulator at the top (for example "iPhone 17"), then press
   the ▶ Run button. The game should open full screen.

6. Check these on the simulator (and on your own iPhone if you plug it in and pick it at the top of Xcode):
   - The splash shows the PW logo on dark blue, then the title screen.
   - The status bar (time, battery) is light text on the dark header.
   - Pinch doesn't zoom the page.
   - Sim a week: after the first one, a "Notifications" card asks to turn them on. Tap **Turn on** and allow.
   - More → **Save backup** → **Download backup** opens the share sheet with a `.json` file.
   - More → **Notifications: On** switches to Off and back.
   - On a real iPhone, a win buzzes. (The simulator has no buzz.)

If the build fails, copy the red error text from Xcode's left panel (the ⚠︎/✕ tab) and send it over.

## App icon and splash

The icon and splash are drawn from `resources/art.html`. To change them, edit that file, then:

```bash
node scripts/app-art.mjs
```

```bash
npx @capacitor/assets generate --iconBackgroundColor '#0b101c' --iconBackgroundColorDark '#0b101c' --splashBackgroundColor '#0b101c' --splashBackgroundColorDark '#0b101c'
```

(The first needs Playwright: `npm i -g playwright`.) The Android and iPhone sizes are already generated and committed; run the second command again only if you change the art.

## Every time the game changes

```bash
npm run cap:sync
```

Then press ▶ in Xcode (or Android Studio) again.

## 2. Put it on the App Store (iPhone)

### Join the Apple Developer Program (once)

1. On the Mac, go to https://developer.apple.com/programs/enroll and sign in with your Apple ID.
2. Enroll as an **Individual**. It's $99 a year. Your legal name shows as the seller on the App Store.
3. Approval usually takes a day or two. You'll get an email.

### Make the app record (once)

1. Open https://appstoreconnect.apple.com → **Apps** → **+** → **New App**.
2. Platform **iOS**. Name **Portal Wars**. If Apple says the name is taken, use **Portal Wars: College GM**.
3. Bundle ID: pick **com.playportalwars.app**. If it isn't in the list, register it first at https://developer.apple.com/account/resources/identifiers (App IDs → App, with Push Notifications left off: the reminders are local).
4. SKU: `portalwars`. Primary language: English (U.S.).
5. Fill in the listing from `docs/app/STORE-LISTING.md` and upload the iPhone screenshots from `docs/app/screenshots/`.

### Sign, archive and send to TestFlight

1. `npm run cap:sync`, then `npx cap open ios`.
2. In Xcode, click **App** in the left sidebar → **Signing & Capabilities**. Tick **Automatically manage signing** and choose your team (your name).
3. At the top, set the run target to **Any iOS Device (arm64)**.
4. **Product → Archive**. When the Organizer window opens, choose the archive → **Distribute App** → **App Store Connect** → **Upload**.
5. After 10–30 minutes the build shows in App Store Connect → **TestFlight**. Add yourself (and friends) as testers and play it on your own phone.

### Submit for review

1. In App Store Connect, open the app → the **1.0** version → **Build** → pick the TestFlight build.
2. Fill in **App Privacy** and **Review notes** from `STORE-LISTING.md`.
3. **Add for Review** → **Submit**. Reviews usually take a day or two.
4. When it's approved, set **NEXT_PUBLIC_APP_LIVE=1** in Vercel (Settings → Environment Variables, Production) and redeploy. That turns on **Move to app** on the website.

## 3. Put it on Google Play (Android, later)

1. Make a developer account at https://play.google.com/console ($25, once). Choose a **personal** account; Google checks your ID.
2. **Create app** → name **Portal Wars**, Game, Free.
3. Build the release file: `npm run cap:sync`, `npx cap open android`, then in Android Studio **Build → Generate Signed App Bundle**. Make a new key store the first time and **keep the file and its password safe**: every update must be signed with it.
4. New personal accounts must run a **closed test with at least 12 testers for 14 days** before going public. Start it as soon as the Android build runs: **Testing → Closed testing** → upload the `.aab`, add testers' emails, and send them the opt-in link.
5. Fill in the store listing, **Data safety** and content rating from `STORE-LISTING.md`, with the Android screenshots.
6. After the 14 days, **Apply for production** and roll the build out.

## Shipping an update

1. Bump the version:
   - iPhone: in Xcode → **App** → **General**, raise **Version** (e.g. 1.0 → 1.1) and **Build** (any higher number).
   - Android: in `android/app/build.gradle`, raise `versionCode` by 1 and set `versionName` to match the iPhone version.
2. `npm run cap:sync`.
3. iPhone: **Product → Archive** → upload → pick the new build in App Store Connect → submit.
   Android: **Generate Signed App Bundle** with the same key store → upload to the production track.

The website updates on its own when `main` is pushed. The app only changes when you ship an update like this, so bundle game changes into an app update every few weeks.
