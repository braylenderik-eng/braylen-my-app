import { afterEach, describe, expect, test, vi } from "vitest";

const native = { value: false };
vi.mock("@capacitor/core", () => ({ Capacitor: { isNativePlatform: () => native.value } }));

import { apiUrl, isNativeApp, SITE_ORIGIN } from "../native";

afterEach(() => {
  native.value = false;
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
