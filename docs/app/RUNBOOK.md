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

You need **Node 24 or newer** (Capacitor's command-line tool requires it). Check with
`node -v`; install from https://nodejs.org if it's older.

1. Install **Xcode** from the Mac App Store, open it once and accept the license.
   Then install **CocoaPods**:

   ```bash
   sudo gem install cocoapods
   ```

2. Get the code and build the app:

   ```bash
   git pull
   ```

   ```bash
   npm ci
   ```

   ```bash
   npx cap add ios
   ```

   ```bash
   npm run cap:sync
   ```

   ```bash
   npx cap open ios
   ```

3. Xcode opens. Pick an iPhone simulator at the top (for example "iPhone 17"), then press
   the ▶ Run button. The game should open full screen.

4. Commit the new `ios/` folder so it's saved:

   ```bash
   git add ios && git commit -m "Add iOS project"
   ```

   ```bash
   git push
   ```

## Every time the game changes

```bash
npm run cap:sync
```

Then press ▶ in Xcode (or Android Studio) again.
