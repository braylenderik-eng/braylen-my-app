import { afterEach, describe, expect, test, vi } from "vitest";

const native = { value: false };
vi.mock("@capacitor/core", () => ({ Capacitor: { isNativePlatform: () => native.value } }));

import { EVENTS, parseEvent, track } from "../appEvents";

afterEach(() => {
  native.value = false;
  vi.unstubAllGlobals();
});

describe("anonymous app counts", () => {
  test("only allow-listed names and rules pass, and extra fields are dropped", () => {
    expect(EVENTS).toEqual(["app_open", "notification_scheduled", "notification_tapped", "save_moved"]);
    expect(parseEvent({ name: "notification_tapped", rule: "recruit:slipping" })).toEqual({ name: "notification_tapped", rule: "recruit:slipping" });
    expect(parseEvent({ name: "app_open", email: "a@b.co", team: "iron" })).toEqual({ name: "app_open" });
    expect(parseEvent({ name: "steal_data" })).toBeNull();
    expect(parseEvent({ name: "notification_tapped", rule: "anything" })).toBeNull();
    expect(parseEvent(null)).toBeNull();
    expect(parseEvent("app_open")).toBeNull();
  });

  test("track never throws when the network fails", async () => {
    native.value = true;
    const fetchMock = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));
    vi.stubGlobal("fetch", fetchMock);
    expect(() => track("app_open")).not.toThrow();
    await new Promise((r) => setTimeout(r, 0));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://playportalwars.com/api/app-event");
    expect(JSON.parse(init.body)).toEqual({ name: "app_open" });
  });

  test("the website never sends counts", () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    track("app_open");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
