// Anonymous counts from the app: which event happened, and for notifications which rule.
// Nothing else is sent: no ids, no save data, no device details.
import { RULE_ORDER, type NoticeRule } from "./game/notify";
import { apiUrl, isNativeApp } from "./native";

export const EVENTS = ["app_open", "notification_scheduled", "notification_tapped", "save_moved"] as const;
export type AppEvent = (typeof EVENTS)[number];

export function parseEvent(body: unknown): { name: AppEvent; rule?: NoticeRule } | null {
  if (!body || typeof body !== "object") return null;
  const { name, rule } = body as { name?: unknown; rule?: unknown };
  if (!EVENTS.includes(name as AppEvent)) return null;
  if (rule === undefined) return { name: name as AppEvent };
  if (!RULE_ORDER.includes(rule as NoticeRule)) return null;
  return { name: name as AppEvent, rule: rule as NoticeRule };
}

/** Count an event. App only; fire-and-forget; a failure is ignored. */
export function track(name: AppEvent, rule?: NoticeRule): void {
  try {
    if (!isNativeApp()) return;
    void fetch(apiUrl("/api/app-event"), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(rule ? { name, rule } : { name }),
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Counting must never break the game.
  }
}
