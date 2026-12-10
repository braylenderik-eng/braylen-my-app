// @vitest-environment node
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

vi.mock("@vercel/functions", () => ({ metric: () => {} }));

import { OPTIONS as transferOptions, POST as transferPost } from "@/app/api/transfer/route";
import { DELETE as transferClaim, GET as transferGet, OPTIONS as claimOptions } from "@/app/api/transfer/[code]/route";
import { OPTIONS as eventOptions, POST as eventPost } from "@/app/api/app-event/route";
import { OPTIONS as waitlistOptions, POST as waitlistPost } from "@/app/api/waitlist/route";

const APP = "capacitor://localhost";
const req = (method: string, body?: unknown) =>
  new Request("https://playportalwars.com/api/x", { method, headers: { origin: APP, "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });

const saved: Record<string, string | undefined> = {};
const KEYS = ["KV_REST_API_URL", "KV_REST_API_TOKEN", "UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN"];
beforeEach(() => KEYS.forEach((k) => ((saved[k] = process.env[k]), delete process.env[k])));
afterEach(() => KEYS.forEach((k) => (saved[k] === undefined ? delete process.env[k] : (process.env[k] = saved[k]))));

describe("API routes answer the app", () => {
  test("preflight requests get CORS headers", async () => {
    for (const handler of [transferOptions, waitlistOptions, eventOptions]) {
      const res = await handler(req("OPTIONS"));
      expect(res.status).toBe(204);
      expect(res.headers.get("access-control-allow-origin")).toBe(APP);
    }
  });
  test("the app may claim a code with DELETE", async () => {
    const res = await claimOptions(req("OPTIONS"));
    expect(res.headers.get("access-control-allow-methods")).toContain("DELETE");
  });
  test("with no database the routes say unavailable, still with CORS", async () => {
    const responses = [
      await transferPost(req("POST", { save: "{}" })),
      await transferGet(req("GET"), { params: Promise.resolve({ code: "ABCDEF" }) }),
      await transferClaim(req("DELETE"), { params: Promise.resolve({ code: "ABCDEF" }) }),
      await waitlistPost(req("POST", { email: "a@b.co" })),
    ];
    for (const res of responses) {
      expect(res.status).toBe(503);
      expect(res.headers.get("access-control-allow-origin")).toBe(APP);
    }
  });
  test("a count is accepted only if it's on the allow-list", async () => {
    const ok = await eventPost(req("POST", { name: "app_open" }));
    expect(ok.status).toBe(204);
    expect(ok.headers.get("access-control-allow-origin")).toBe(APP);
    expect((await eventPost(req("POST", { name: "who_are_you" }))).status).toBe(400);
  });
});
