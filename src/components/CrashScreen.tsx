"use client";

import { RECOVERY_KEY, STORAGE_KEY } from "@/lib/game/state";

/**
 * Shown if something breaks while playing. The save is never deleted from here: it can be downloaded,
 * or set aside (kept under RECOVERY_KEY) so the game can start fresh.
 */
export function CrashScreen({ retry, reload = () => window.location.reload() }: { retry: () => void; reload?: () => void }) {
  const read = () => {
    try {
      return window.localStorage.getItem(STORAGE_KEY) ?? window.localStorage.getItem(RECOVERY_KEY);
    } catch {
      return null;
    }
  };
  const download = () => {
    const raw = read();
    if (!raw) return;
    const url = URL.createObjectURL(new Blob([raw], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "portal-wars-save.json";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const setAside = () => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) window.localStorage.setItem(RECOVERY_KEY, raw);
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
