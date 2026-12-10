// The "Get updates" list: who wants to hear about new Portal Wars features.
// The logic lives here, separate from Redis, so it can be tested without a database.

import { createHash, timingSafeEqual } from "node:crypto";

/** The two things the waitlist needs from storage. */
export interface WaitlistStore {
  /** Save an email with when it joined. False if it was already on the list. */
  add(email: string, at: string): Promise<boolean>;
  /** Count one attempt against a rate-limit key (the count resets after an hour). */
  hit(key: string): Promise<number>;
}

export type WaitlistResult =
  | { ok: true; status: "joined" | "already" }
  | { ok: false; status: "invalid" | "slow-down" };

/** Tries per address per hour before we ask them to slow down. */
export const TRIES_PER_HOUR = 5;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** A clean, lowercase email, or null if it isn't one. */
export function normalizeEmail(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const email = raw.trim().toLowerCase();
  if (email.length > 254 || !EMAIL.test(email)) return null;
  return email;
}

export async function joinWaitlist(
  store: WaitlistStore,
  body: { email?: unknown; website?: unknown },
  ip: string,
  now: Date = new Date(),
): Promise<WaitlistResult> {
  // The form has a hidden "website" field people never see. Bots fill it in: tell them it worked and save nothing.
  if (typeof body.website === "string" && body.website.trim() !== "") return { ok: true, status: "joined" };
  const email = normalizeEmail(body.email);
  if (!email) return { ok: false, status: "invalid" };
  if ((await store.hit(`waitlist:tries:${ip}`)) > TRIES_PER_HOUR) return { ok: false, status: "slow-down" };
  const added = await store.add(email, now.toISOString());
  return { ok: true, status: added ? "joined" : "already" };
}

/** One CSV cell: quoted when needed, and defused if a spreadsheet would run it as a formula. */
function cell(v: string) {
  const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** The list as a CSV (email, joined), oldest signup first. */
export function waitlistCsv(list: Record<string, string>): string {
  const rows = Object.entries(list).sort(([, a], [, b]) => a.localeCompare(b));
  return ["email,joined", ...rows.map(([email, joined]) => `${cell(email)},${cell(joined)}`)].join("\n") + "\n";
}

/** Whether a request's key opens the export. No key set on the server means the export is off. */
export function canExport(given: string | null | undefined, secret: string | undefined): boolean {
  if (!secret || !given) return false;
  const digest = (v: string) => createHash("sha256").update(v).digest();
  return timingSafeEqual(digest(given), digest(secret));
}
