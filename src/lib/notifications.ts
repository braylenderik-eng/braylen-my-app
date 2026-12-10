// The app's one daily reminder: chosen from the save (lib/game/notify), sent about a day after the
// player last played (lib/notifyTime), and only with permission and the setting on. A notice counts
// as sent once its time has passed; until then, playing again just moves it later.
import { LocalNotifications } from "@capacitor/local-notifications";
import { track } from "./appEvents";
import { markSent, pickNotification, type Notice, type NoticeRule, type Screen, type SentLog } from "./game/notify";
import type { GameState } from "./game/state";
import { isNativeApp } from "./native";
import { sendAt } from "./notifyTime";

export const SENT_KEY = "portal-wars-notify-sent";
export const OFF_KEY = "portal-wars-notify-off";
export const NOTICE_ID = 1;
/** The scheduled reminder that hasn't gone out yet: it only counts as sent once its time passes. */
export const PENDING_KEY = "portal-wars-notify-pending";

interface Pending {
  key: string;
  level: number;
  at: number; // ms when it goes out
}

const SCREENS: Screen[] = ["/", "/recruiting", "/sim", "/portal", "/coach"];

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}
function write(key: string, value: string | null) {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    // Storage blocked: the setting just won't stick.
  }
}

function sentLog(): SentLog {
  try {
    const v = JSON.parse(read(SENT_KEY) ?? "{}");
    return v && typeof v === "object" ? v : {};
  } catch {
    return {};
  }
}

function readPending(): Pending | null {
  try {
    const v = JSON.parse(read(PENDING_KEY) ?? "null");
    return v && typeof v.key === "string" && typeof v.level === "number" && typeof v.at === "number" ? v : null;
  } catch {
    return null;
  }
}

export function notificationsOff(): boolean {
  return read(OFF_KEY) === "1";
}

export function setNotificationsOff(off: boolean): void {
  write(OFF_KEY, off ? "1" : null);
  if (off) write(PENDING_KEY, null); // cancelled, so it never goes out
  if (off && isNativeApp()) LocalNotifications.cancel({ notifications: [{ id: NOTICE_ID }] }).catch(() => {});
}

/** Ask the system for permission (the player tapped "Turn on"). True when granted. */
export async function askPermission(): Promise<boolean> {
  if (!isNativeApp()) return false;
  try {
    return (await LocalNotifications.requestPermissions()).display === "granted";
  } catch {
    return false;
  }
}

/** Replace the pending reminder with the best one for this save. Never asks for permission, never throws. */
export async function reschedule(s: GameState, now: Date = new Date()): Promise<Notice | null> {
  if (!isNativeApp()) return null;
  try {
    if (notificationsOff()) {
      write(PENDING_KEY, null);
      await LocalNotifications.cancel({ notifications: [{ id: NOTICE_ID }] });
      return null;
    }
    if ((await LocalNotifications.checkPermissions()).display !== "granted") return null;
    let sent = sentLog();
    // The last one scheduled has gone out if its time has passed: from now on it's sent.
    const pending = readPending();
    if (pending && pending.at <= now.getTime()) {
      sent = markSent(sent, { key: pending.key, level: pending.level } as Notice);
      write(SENT_KEY, JSON.stringify(sent));
    }
    const n = pickNotification(s, sent);
    if (!n) {
      write(PENDING_KEY, null);
      await LocalNotifications.cancel({ notifications: [{ id: NOTICE_ID }] });
      return null;
    }
    // Scheduling the same id replaces the pending one, so there's never a moment with no reminder.
    const at = sendAt(now);
    await LocalNotifications.schedule({
      notifications: [{ id: NOTICE_ID, title: n.title, body: n.body, schedule: { at, allowWhileIdle: true }, extra: { screen: n.screen, key: n.key, rule: n.rule } }],
    });
    write(PENDING_KEY, JSON.stringify({ key: n.key, level: n.level, at: at.getTime() } satisfies Pending));
    // Count a new notice, not the same one moved later because the player kept playing.
    if (!pending || pending.at <= now.getTime() || pending.key !== n.key || pending.level !== n.level) track("notification_scheduled", n.rule);
    return n;
  } catch {
    return null;
  }
}

/** Open the notice's screen when the player taps it. Returns an unsubscribe. */
export function onNoticeTap(go: (screen: Screen) => void): () => void {
  if (!isNativeApp()) return () => {};
  let handle: { remove: () => Promise<void> } | null = null;
  let done = false;
  LocalNotifications.addListener("localNotificationActionPerformed", (a) => {
    const extra = (a?.notification?.extra ?? {}) as { screen?: string; rule?: string };
    const screen = SCREENS.includes(extra.screen as Screen) ? (extra.screen as Screen) : "/";
    if (extra.rule) track("notification_tapped", extra.rule as NoticeRule);
    go(screen);
  })
    .then((h) => {
      if (done) void h.remove();
      else handle = h;
    })
    .catch(() => {});
  return () => {
    done = true;
    handle?.remove().catch(() => {});
  };
}
