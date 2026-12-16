# Store listing — Portal Wars

Copy and answers for App Store Connect and the Google Play Console. Paste them as they are.

## Name and subtitle

- **Name:** Portal Wars
  - If Apple says the name is taken: **Portal Wars: College GM**
- **Subtitle (App Store, 30 characters max):** College football GM
- **Short description (Google Play, 80 characters max):** Run a college football program. Recruit, work the portal, win the rivalry.

## Description

> You're the GM now.
>
> Portal Wars puts you in charge of a college football program. Build the roster, win the recruiting battles, and keep your stars from walking out the door.
>
> - **Recruit.** Pitch, host visits and make offers. Rivals push every week, and Signing Day doesn't wait.
> - **Work the portal.** One transfer window a year. Scout who's leaving, then bid with next year's cap room.
> - **Manage the money.** NIL deals and a cap that's never quite big enough.
> - **Call the big plays.** Watch your games live and make the call on fourth down.
> - **Win the rivalry.** Every season builds toward the games that matter most, then the 12-team playoff.
>
> One heads-up a day, at most, when a recruit is slipping or a rival makes a move. You can turn it off anytime.
>
> Free to play. No ads. No account needed. Your dynasty stays on your phone.
>
> Every team, school and player in Portal Wars is fictional.

## Keywords (App Store, 100 characters max, comma-separated)

```
college football,football gm,dynasty,recruiting,transfer portal,nil,coach,sports manager,playoff
```

## Category and price

- **Primary category:** Games → Sports
- **Secondary category (optional):** Games → Simulation
- **Price:** Free. No in-app purchases.
- **Age rating:** answer "None" to every content question. That gives 4+ on the App Store and "Everyone" on Google Play.

## URLs

- **Support URL:** https://playportalwars.com
- **Marketing URL (optional):** https://playportalwars.com
- **Privacy policy URL:** https://playportalwars.com/privacy

## App privacy answers (App Store "App Privacy" section)

- **Do you or your partners collect data from this app?** Yes.
- **Usage Data → Product Interaction:** used for Analytics, not linked to the user, not used for tracking.
- **Contact Info → Email Address:** used for Developer's Advertising or Marketing, linked to the user, not used for tracking.
- Nothing else. The store page then shows Contact Info under "Data Linked to You" and Usage Data under "Data Not Linked to You".

What that covers: the app sends anonymous counts (the app was opened, a notification was scheduled or tapped, a save was moved). There's no ID, no device info and no account. Saves stay on the phone. A "Move to app" code holds a save for up to 24 hours and is deleted when it's used.

Email: the title screen's "Get updates" box stores an email only when someone types one in, which is why Email Address is declared.

## Google Play "Data safety" answers

- **Does your app collect or share any of the required user data types?** Yes.
- **App activity → App interactions:** collected, not shared. Purpose: Analytics. (Anonymous counts, not tied to a person.)
- **Personal info → Email address:** collected only if the user enters it (optional). Purpose: Developer communications.
- **Is all data encrypted in transit?** Yes.
- **Can users ask for data to be deleted?** Yes, through the contact on the privacy page.

## Screenshots

In `docs/app/screenshots/`, made with `node scripts/store-screenshots.mjs http://localhost:3000` while `npm run dev` (or `npm start`) is running:

| File | Store slot |
|---|---|
| `iphone-1-home.png` … `iphone-10-new-dynasty.png` | App Store, iPhone 6.3" (1206 × 2622) |
| `ipad-1-home.png` … `ipad-10-new-dynasty.png` | App Store, iPad 13" (2064 × 2752) |
| `android-1-home.png` … `android-10-new-dynasty.png` | Google Play phone screenshots (1080 × 1920) |

Upload them in number order: home, live game, recruiting, portal, rankings, game plan, roster, news, press conference (player card on iPad), new dynasty.

### App previews (videos)

In `docs/app/previews/`, made with `node scripts/store-previews.mjs http://localhost:3124` while the site runs (`ONLY=iphone` or `ONLY=ipad` records one):

| File | Store slot |
|---|---|
| `iphone-preview.mp4` | App Store, iPhone app preview (886 × 1920, under 30 s) |
| `ipad-preview.mp4` | App Store, iPad 13" app preview (1200 × 1600, under 30 s) |

Each walks through the title screen, home, game plan, a live game at 4×, recruiting, the portal and the rankings. They have a silent sound track (App Store Connect rejects previews with none). The poster frame is picked in App Store Connect after upload.

## Review notes for Apple (App Review Information → Notes)

> Portal Wars is a single-player college football management game. No sign-in is needed: tap "Quick start" on the first screen to play. All teams and players are fictional. Notifications are local (scheduled on the device) and only ask for permission after the player has played a week. The optional "Get updates" box on the title screen collects an email for occasional news, and the app sends anonymous usage counts for analytics, as described in the privacy policy.
