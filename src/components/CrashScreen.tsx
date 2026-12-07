"use client";

import { STORAGE_KEY } from "@/lib/game/state";
import { downloadText, keepRecovered, listRecovered } from "@/lib/recovery";

/**
 * Shown if something breaks while playing. The save is never deleted from here: it can be downloaded,
 * or set aside (kept by lib/recovery, never overwritten) so the game can start fresh.
 */
export function CrashScreen({ retry, reload = () => window.location.reload() }: { retry: () => void; reload?: () => void }) {
  const download = () => {
    let raw: string | null = null;
    try {
      raw = window.localStorage.getItem(STORAGE_KEY);
    } catch {
      // Storage unavailable.
    }
    raw ??= listRecovered().at(-1)?.raw ?? null;
    if (raw) downloadText(raw, "portal-wars-save.json");
  };
  const setAside = () => {
    try {
      keepRecovered(window.localStorage.getItem(STORAGE_KEY));
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Storage is unavailable; reloading still starts fresh.
    }
    reload();
  };
  const btn = "font-display w-full rounded-md px-4 py-3 text-sm font-semibold tracking-wider";
  return (
    <div className="mx-auto max-w-md px-4 py-16 text-center">
      <h1 className="font-display text-3xl font-bold">Something went wrong</h1>
      <p className="mt-3 text-sm text-muted">
        The game hit an error. Your save is still on this device. Try again first; if it keeps happening, download your save and send it with your bug
        report.
      </p>
      <div className="mt-6 grid gap-3">
        <button onClick={retry} className={`${btn} bg-accent text-white`}>
          Try again
        </button>
        <button onClick={download} className={`${btn} border border-line-2 text-text`}>
          Download my save
        </button>
        <button onClick={setAside} className={`${btn} text-muted`}>
          Set my save aside and start fresh
        </button>
      </div>
    </div>
  );
}
