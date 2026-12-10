import { describe, expect, test } from "vitest";
import { APP_ORIGINS, corsHeaders } from "../cors";

describe("corsHeaders", () => {
  test("the app's origins are allowed", () => {
    for (const o of APP_ORIGINS) expect(corsHeaders(o)["Access-Control-Allow-Origin"]).toBe(o);
    expect(corsHeaders("capacitor://localhost")["Access-Control-Allow-Origin"]).toBe("capacitor://localhost");
  });
  test("anyone else gets nothing", () => {
    expect(corsHeaders("https://evil.example")).toEqual({});
    expect(corsHeaders(null)).toEqual({});
  });
});
