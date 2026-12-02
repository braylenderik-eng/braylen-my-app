import { describe, expect, test } from "vitest";
import { exportSave, importSave, initialState, reducer, STATE_VERSION } from "../state";

describe("save backups", () => {
  test("a backup restores the same dynasty", () => {
    let s = initialState(42);
    s = reducer(s, { type: "sim/week" });
    const back = importSave(exportSave(s));
    expect(back).toEqual(s);
    // Restoring replaces whatever was there.
    expect(reducer(initialState(7), { type: "save/import", state: back! })).toEqual(s);
  });

  test("a bare save (not wrapped in a backup file) and an older version both load", () => {
    const s = initialState(5);
    expect(importSave(JSON.stringify(s))?.seed).toBe(5);
    const old = { ...s, version: 11 };
    expect(importSave(JSON.stringify(old))).toMatchObject({ seed: 5, version: STATE_VERSION });
  });

  test("anything else is refused instead of starting a new game", () => {
    for (const junk of ["", "{oops", "null", "[]", JSON.stringify({ app: "portal-wars", save: { hello: 1 } }), JSON.stringify({ version: 2, seed: 9 })]) {
      expect(importSave(junk)).toBeNull();
    }
  });
});
