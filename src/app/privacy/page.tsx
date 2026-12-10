export const metadata = { title: "Privacy · Portal Wars", description: "What Portal Wars keeps, and what it doesn't." };

const UPDATED = "December 10, 2026";

/** The privacy policy for the website and the iPhone/Android app (linked from the store listings). */
export default function Page() {
  return (
    <article className="mx-auto max-w-2xl py-6 text-sm leading-relaxed text-muted">
      <h1 className="font-display text-3xl font-bold text-text">Privacy</h1>
      <p className="mt-1 text-xs text-dim">Last updated {UPDATED}</p>

      <p className="mt-5">
        Portal Wars is a free, fictional college football GM game. It has no accounts, no ads and no tracking. Here is everything it keeps.
      </p>

      <h2 className="font-display mt-6 text-lg text-text">Your dynasty</h2>
      <p className="mt-2">
        Your save stays on your device: in your browser on the website, and in the app&apos;s own storage in the app. It isn&apos;t sent to us.
        Deleting the app or clearing your browser data deletes it, so use Save backup to keep a copy.
      </p>

      <h2 className="font-display mt-6 text-lg text-text">Moving a save to the app</h2>
      <p className="mt-2">
        If you use Move to app, your save is uploaded and held under a one-time code so the app can download it. Transfer codes expire after 24
        hours, and the save is deleted as soon as the app picks it up, whichever comes first.
      </p>

      <h2 className="font-display mt-6 text-lg text-text">Updates by email</h2>
      <p className="mt-2">
        We keep an email address only if you enter one in Get updates. We use it to tell you about new features and seasons, now and then,
        and never share or sell it. Ask us to remove it at any time.
      </p>

      <h2 className="font-display mt-6 text-lg text-text">Anonymous usage counts (app)</h2>
      <p className="mt-2">
        The app sends anonymous usage counts not linked to you: that it was opened, that a reminder was scheduled or tapped (and which kind,
        like &ldquo;a recruit is slipping&rdquo;), and that a save was moved in. No name, email, device ID, location or save data goes with them.
        They help us see whether reminders are useful or annoying.
      </p>

      <h2 className="font-display mt-6 text-lg text-text">Notifications (app)</h2>
      <p className="mt-2">
        If you turn them on, the app schedules at most one reminder a day on your phone, chosen from your own save. Nothing is sent from a
        server. Turn them off any time in More.
      </p>

      <h2 className="font-display mt-6 text-lg text-text">Hosting</h2>
      <p className="mt-2">
        The website is hosted on Vercel, and the update list and transfer codes are stored with Upstash. Like any website, requests pass
        through their servers, which may keep standard logs (such as IP addresses) for a short time for security.
      </p>

      <h2 className="font-display mt-6 text-lg text-text">Children</h2>
      <p className="mt-2">Portal Wars doesn&apos;t knowingly collect personal information from children under 13.</p>

      <h2 className="font-display mt-6 text-lg text-text">Questions</h2>
      <p className="mt-2">
        Use Send feedback in the game, or reach us through{" "}
        <a href="https://playportalwars.com" className="text-accent-hi underline-offset-4 hover:underline">
          playportalwars.com
        </a>
        .
      </p>
    </article>
  );
}
