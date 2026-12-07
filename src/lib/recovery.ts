// Saves that couldn't be opened, or that a player set aside after a crash. Each one gets its own slot,
// so nothing kept is ever overwritten; the newest few are kept. Browser-only.

import { RECOVERY_KEY } from "./game/state";

const PREFIX = `${RECOVERY_KEY}:`;
const MAX_KEPT = 5;

export interface Recovered {
  key: string;
  raw: string;
}

/** Every kept save, oldest first. */
export function listRecovered(): Recovered[] {
  const out: Recovered[] = [];
  try {
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (!key || (key !== RECOVERY_KEY && !key.startsWith(PREFIX))) continue;
      const raw = window.localStorage.getItem(key);
      if (raw) out.push({ key, raw });
    }
  } catch {
    // Storage unavailable.
  }
  return out.sort((a, b) => a.key.localeCompare(b.key, undefined, { numeric: true }));
}

/** Keep a save (no-op if it's already kept). Drops the oldest beyond MAX_KEPT. */
export function keepRecovered(raw: string | null) {
  if (!raw) return;
  const kept = listRecovered();
  if (kept.some((r) => r.raw === raw)) return;
  try {
    let n = Date.now();
    while (window.localStorage.getItem(PREFIX + n) !== null) n++;
    window.localStorage.setItem(PREFIX + n, raw);
    for (const old of kept.slice(0, Math.max(0, kept.length + 1 - MAX_KEPT))) window.localStorage.removeItem(old.key);
  } catch {
    // Nothing more we can do; the caller leaves the original in place.
  }
}

export function dismissRecovered(key: string) {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore.
  }
}

/** Offer a save as a file download. */
export function downloadText(raw: string, filename: string) {
  const url = URL.createObjectURL(new Blob([raw], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
