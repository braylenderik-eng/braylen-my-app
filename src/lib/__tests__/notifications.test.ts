process.env.TZ = "America/Chicago";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

const { native, perm, LN, tracked } = vi.hoisted(() => {
  const perm = { display: "granted" as string };
  return {
    native: { value: true },
    perm,
    tracked: [] as [string, string | undefined][],
    LN: {
      checkPermissions: vi.fn(async () => ({ display: perm.display })),
      requestPermissions: vi.fn(async () => ({ display: perm.display })),
      cancel: vi.fn(async () => {}),
      schedule: vi.fn(async () => ({ notifications: [] })),
      addListener: vi.fn(async () => ({ remove: async () => {} })),
    },
  };
});
vi.mock("@capacitor/core", () => ({ Capacitor: { isNativePlatform: () => native.value } }));
vi.mock("@capacitor/local-notifications", () => ({ LocalNotifications: LN }));
vi.mock("../appEvents", () => ({ track: (name: string, rule?: string) => tracked.push([name, rule]) }));

import type { Scenario } from "../game/events";
import type { CoachProfile } from "../game/program";
import { ALL_TEAMS } from "../game/season";
import { createDynasty, type GameState } from "../game/state";
import { NOTICE_ID, notificationsOff, OFF_KEY, onNoticeTap, reschedule, SENT_KEY, setNotificationsOff } from "../notifications";
import { sendAt } from "../notifyTime";

const COACH = { name: "Bot", almaMater: "Test", offense: "spread", defense: "attacking" } as CoachProfile;
const flip: Scenario = { id: "sc-1", kind: "flip", week: 3, deadline: 3, title: "A rival is trying to flip your commit", body: "", options: [{ id: "a", label: "A", detail: "" }], defaultOption: "a" };
const base = createDynasty(COACH, ALL_TEAMS[0], 7);
// Only the flip decision qualifies (no points left for visits).
const state: GameState = { ...base, scenarios: { open: [flip], log: [] }, recruiting: base.recruiting && { ...base.recruiting, points: 0 } };
const NOW = new Date("2026-12-10T15:00:00");

beforeEach(() => {
  window.localStorage.clear();
  native.value = true;
  perm.display = "granted";
  tracked.length = 0;
  Object.values(LN).forEach((f) => f.mockClear());
});
afterEach(() => vi.clearAllMocks());

describe("reschedule", () => {
  test("schedules exactly one notification at sendAt(now), replacing the old one in one call", async () => {
    const n = await reschedule(state, NOW);
    expect(n?.rule).toBe("decision:flip");
    // Same id replaces the pending one. No separate cancel: if iOS suspends the app between two
    // calls after pause, a cancel-then-schedule would leave no reminder at all.
    expect(LN.cancel).not.toHaveBeenCalled();
    expect(LN.schedule).toHaveBeenCalledTimes(1);
    const [{ notifications }] = LN.schedule.mock.calls[0] as unknown as [{ notifications: { id: number; title: string; body: string; schedule: { at: Date }; extra: Record<string, string> }[] }];
    expect(notifications).toHaveLength(1);
    expect(notifications[0].id).toBe(NOTICE_ID);
    expect(notifications[0].body).toBe(n!.body);
    expect(notifications[0].schedule.at.getTime()).toBe(sendAt(NOW).getTime());
    expect(notifications[0].extra).toEqual({ screen: "/", key: n!.key, rule: "decision:flip" });
    expect(window.localStorage.getItem(SENT_KEY)).toBeNull(); // not sent until it goes out
    expect(tracked).toEqual([["notification_scheduled", "decision:flip"]]);
  });

  test("leaving the app before it goes out keeps the same notice, later", async () => {
    await reschedule(state, NOW);
    LN.schedule.mockClear();
    tracked.length = 0;
    const later = new Date(NOW.getTime() + 3_600_000);
    expect((await reschedule(state, later))?.rule).toBe("decision:flip");
    const [{ notifications }] = LN.schedule.mock.calls[0] as unknown as [{ notifications: { schedule: { at: Date } }[] }];
    expect(notifications[0].schedule.at.getTime()).toBe(sendAt(later).getTime());
    expect(tracked).toEqual([]); // the same notice moved, not a new one
  });

  test("a notice that already went out isn't scheduled twice", async () => {
    const n = await reschedule(state, NOW);
    LN.schedule.mockClear();
    const nextDay = new Date(sendAt(NOW).getTime() + 60_000);
    expect(await reschedule(state, nextDay)).toBeNull();
    expect(LN.schedule).not.toHaveBeenCalled();
    expect(LN.cancel).toHaveBeenCalledWith({ notifications: [{ id: NOTICE_ID }] }); // nothing new: clear the old one
    expect(JSON.parse(window.localStorage.getItem(SENT_KEY)!)).toEqual({ [n!.key]: 0 });
  });

  test("turned off: nothing is scheduled, and the pending one is cancelled", async () => {
    setNotificationsOff(true);
    expect(notificationsOff()).toBe(true);
    expect(window.localStorage.getItem(OFF_KEY)).toBe("1");
    expect(await reschedule(state, NOW)).toBeNull();
    expect(LN.schedule).not.toHaveBeenCalled();
    setNotificationsOff(false);
    expect(notificationsOff()).toBe(false);
  });

  test("permission denied: nothing scheduled, no prompt, no throw", async () => {
    perm.display = "denied";
    await expect(reschedule(state, NOW)).resolves.toBeNull();
    expect(LN.schedule).not.toHaveBeenCalled();
    expect(LN.requestPermissions).not.toHaveBeenCalled();
  });

  test("a plugin failure never throws", async () => {
    LN.schedule.mockRejectedValueOnce(new Error("boom"));
    await expect(reschedule(state, NOW)).resolves.toBeNull();
  });

  test("the website makes no plugin calls", async () => {
    native.value = false;
    expect(await reschedule(state, NOW)).toBeNull();
    expect(LN.checkPermissions).not.toHaveBeenCalled();
    expect(LN.schedule).not.toHaveBeenCalled();
  });
});

describe("onNoticeTap", () => {
  test("a tap opens the notice's screen and is counted", async () => {
    const go = vi.fn();
    onNoticeTap(go);
    await Promise.resolve();
    const [event, handler] = LN.addListener.mock.calls[0] as unknown as [string, (a: unknown) => void];
    expect(event).toBe("localNotificationActionPerformed");
    handler({ actionId: "tap", notification: { id: 1, extra: { screen: "/recruiting", key: "slip:x", rule: "recruit:slipping" } } });
    expect(go).toHaveBeenCalledWith("/recruiting");
    expect(tracked).toContainEqual(["notification_tapped", "recruit:slipping"]);
  });

  test("an unknown screen goes home", async () => {
    const go = vi.fn();
    onNoticeTap(go);
    await Promise.resolve();
    const [, handler] = LN.addListener.mock.calls[0] as unknown as [string, (a: unknown) => void];
    handler({ actionId: "tap", notification: { id: 1, extra: { screen: "https://evil.example" } } });
    expect(go).toHaveBeenCalledWith("/");
  });
});
