import { afterEach, describe, expect, test, vi } from "vitest";

const { native, calls } = vi.hoisted(() => ({ native: { value: false }, calls: [] as [string, unknown][] }));
const rec = (name: string) => async (arg?: unknown) => {
  calls.push([name, arg]);
  return name === "Filesystem.writeFile" ? { uri: "file:///cache/save.json" } : undefined;
};
vi.mock("@capacitor/core", () => ({ Capacitor: { isNativePlatform: () => native.value } }));
vi.mock("@capacitor/haptics", () => ({
  Haptics: { notification: rec("Haptics.notification"), impact: rec("Haptics.impact") },
  NotificationType: { Success: "SUCCESS" },
  ImpactStyle: { Light: "LIGHT" },
}));
vi.mock("@capacitor/filesystem", () => ({ Filesystem: { writeFile: rec("Filesystem.writeFile") }, Directory: { Cache: "CACHE" }, Encoding: { UTF8: "utf8" } }));
vi.mock("@capacitor/share", () => ({ Share: { share: rec("Share.share") } }));
vi.mock("@capacitor/browser", () => ({ Browser: { open: rec("Browser.open") } }));

import { apiUrl, haptic, isNativeApp, openExternal, shareFile, SITE_ORIGIN } from "../native";

afterEach(() => {
  native.value = false;
  calls.length = 0;
});

describe("apiUrl", () => {
  test("the app calls the live site", () => {
    native.value = true;
    expect(isNativeApp()).toBe(true);
    expect(apiUrl("/api/waitlist")).toBe("https://playportalwars.com/api/waitlist");
    expect(SITE_ORIGIN).toBe("https://playportalwars.com");
  });
  test("the website keeps relative paths", () => {
    expect(isNativeApp()).toBe(false);
    expect(apiUrl("/api/waitlist")).toBe("/api/waitlist");
  });
});

describe("native touches", () => {
  test("haptics do nothing on the website", async () => {
    haptic("success");
    haptic("light");
    await new Promise((r) => setTimeout(r, 20));
    expect(calls).toEqual([]);
  });
  test("haptics in the app", async () => {
    native.value = true;
    haptic("success");
    haptic("light");
    await vi.waitFor(() => expect(calls).toHaveLength(2));
    expect(calls).toEqual([
      ["Haptics.notification", { type: "SUCCESS" }],
      ["Haptics.impact", { style: "LIGHT" }],
    ]);
  });
  test("a shared file is written to the cache, then handed to the share sheet", async () => {
    native.value = true;
    await shareFile("portal-wars-iron-season-2.json", "{}");
    expect(calls.map(([n]) => n)).toEqual(["Filesystem.writeFile", "Share.share"]);
    expect(calls[0][1]).toEqual({ path: "portal-wars-iron-season-2.json", data: "{}", directory: "CACHE", encoding: "utf8" });
    expect(calls[1][1]).toMatchObject({ files: ["file:///cache/save.json"] });
  });
  test("outside links open in the in-app browser", async () => {
    native.value = true;
    openExternal("https://example.com/feedback");
    await vi.waitFor(() => expect(calls).toHaveLength(1));
    expect(calls).toEqual([["Browser.open", { url: "https://example.com/feedback" }]]);
  });
});
