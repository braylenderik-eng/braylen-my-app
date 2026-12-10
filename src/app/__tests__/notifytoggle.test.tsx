import { act, renderHook } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";
import { useNotifyToggle, BLOCKED_COPY } from "@/components/useNotifyToggle";
import type { CoachProfile } from "@/lib/game/program";
import { ALL_TEAMS } from "@/lib/game/season";
import { createDynasty } from "@/lib/game/state";
import { notificationsOff, setNotificationsOff } from "@/lib/notifications";

const { LN } = vi.hoisted(() => ({
  LN: {
    checkPermissions: vi.fn(async () => ({ display: "granted" })),
    requestPermissions: vi.fn(async () => ({ display: "denied" })),
    cancel: vi.fn(async () => {}),
    schedule: vi.fn(async () => ({ notifications: [] })),
    addListener: vi.fn(async () => ({ remove: async () => {} })),
  },
}));
vi.mock("@capacitor/core", () => ({ Capacitor: { isNativePlatform: () => true } }));
vi.mock("@capacitor/local-notifications", () => ({ LocalNotifications: LN }));

const COACH = { name: "Bot", almaMater: "Test", offense: "spread", defense: "attacking" } as CoachProfile;
const state = createDynasty(COACH, ALL_TEAMS[0], 3);

beforeEach(() => {
  window.localStorage.clear();
  vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 204 })));
  LN.requestPermissions.mockClear();
});

test("turning on when the phone refuses permission flips back to Off and says why", async () => {
  setNotificationsOff(true);
  LN.requestPermissions.mockResolvedValueOnce({ display: "denied" });
  const { result } = renderHook(() => useNotifyToggle(state));
  expect(result.current.on).toBe(false);
  await act(async () => result.current.toggle());
  expect(result.current.on).toBe(false);
  expect(notificationsOff()).toBe(true);
  expect(result.current.note).toBe(BLOCKED_COPY);
});

test("turning on with permission stays On with no note", async () => {
  setNotificationsOff(true);
  LN.requestPermissions.mockResolvedValueOnce({ display: "granted" });
  const { result } = renderHook(() => useNotifyToggle(state));
  await act(async () => result.current.toggle());
  expect(result.current.on).toBe(true);
  expect(notificationsOff()).toBe(false);
  expect(result.current.note).toBe("");
});

test("turning off never asks the phone", async () => {
  const { result } = renderHook(() => useNotifyToggle(state));
  expect(result.current.on).toBe(true);
  await act(async () => result.current.toggle());
  expect(result.current.on).toBe(false);
  expect(LN.requestPermissions).not.toHaveBeenCalled();
});
