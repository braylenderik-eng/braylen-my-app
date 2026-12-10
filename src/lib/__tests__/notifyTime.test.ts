process.env.TZ = "America/Chicago";
import { describe, expect, test } from "vitest";
import { DELAY_HOURS, QUIET_END, QUIET_START, sendAt } from "../notifyTime";

const at = (s: string) => new Date(s); // offsetless ISO = local time
const local = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}:${String(d.getSeconds()).padStart(2, "0")}`;

describe("sendAt", () => {
  test("constants", () => {
    expect([DELAY_HOURS, QUIET_START, QUIET_END]).toEqual([20, 21, 9]);
  });
  test.each([
    ["2026-12-10T10:00:00", "2026-12-11 09:00:00"], // lands 06:00 → morning
    ["2026-12-10T15:00:00", "2026-12-11 11:00:00"], // daytime, unchanged
    ["2026-12-10T01:00:00", "2026-12-11 09:00:00"], // lands 21:00 → next morning
    ["2026-12-10T13:00:00", "2026-12-11 09:00:00"], // lands exactly 09:00
    ["2026-12-10T03:30:00", "2026-12-11 09:00:00"], // lands 23:30 → next morning
  ])("triggered %s sends at %s", (from, want) => {
    expect(local(sendAt(at(from)))).toBe(want);
  });
});
