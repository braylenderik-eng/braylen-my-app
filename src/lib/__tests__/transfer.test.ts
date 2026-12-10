import { describe, expect, test } from "vitest";
import { CODE_ALPHABET, makeCode, MAX_SAVE_BYTES, normalizeCode, peekSave, putSave, takeSave, type TransferStore } from "../transfer";

function memoryStore(): TransferStore {
  const saves = new Map<string, string>();
  const hits = new Map<string, number>();
  return {
    async put(code, save) {
      if (saves.has(code)) return false;
      saves.set(code, save);
      return true;
    },
    async peek(code) {
      return saves.get(code) ?? null;
    },
    async take(code) {
      const s = saves.get(code) ?? null;
      saves.delete(code);
      return s;
    },
    async hit(key) {
      const n = (hits.get(key) ?? 0) + 1;
      hits.set(key, n);
      return n;
    },
  };
}

const SAVE = JSON.stringify({ version: 12, season: 2, team: "iron" });

describe("save transfer", () => {
  test("looking at a code leaves it for the claim", async () => {
    const store = memoryStore();
    const put = await putSave(store, { save: SAVE }, "1.1.1.1");
    if (!put.ok) throw new Error("put failed");
    expect(await peekSave(store, put.code, "2.2.2.2")).toEqual({ ok: true, save: SAVE });
    expect(await peekSave(store, put.code.toLowerCase(), "2.2.2.2")).toEqual({ ok: true, save: SAVE });
    expect(await takeSave(store, put.code, "2.2.2.2")).toEqual({ ok: true, save: SAVE });
    expect(await peekSave(store, put.code, "2.2.2.2")).toEqual({ ok: false, status: "gone" });
    expect(await peekSave(store, "nope", "3.3.3.3")).toEqual({ ok: false, status: "invalid" });
  });

  test("a code moves the save exactly once", async () => {
    const store = memoryStore();
    const put = await putSave(store, { save: SAVE }, "1.1.1.1");
    expect(put.ok).toBe(true);
    if (!put.ok) return;
    expect(put.code).toMatch(new RegExp(`^[${CODE_ALPHABET}]{6}$`));
    expect(await takeSave(store, put.code, "2.2.2.2")).toEqual({ ok: true, save: SAVE });
    expect(await takeSave(store, put.code, "2.2.2.2")).toEqual({ ok: false, status: "gone" });
  });

  test("codes are forgiving about case, spaces and dashes", async () => {
    expect(normalizeCode(" k7m-2qp ")).toBe("K7M2QP");
    expect(normalizeCode("K7M2Q0")).toBeNull(); // 0 isn't in the alphabet
    expect(normalizeCode("K7M2Q")).toBeNull();
    const store = memoryStore();
    const put = await putSave(store, { save: SAVE }, "1.1.1.1");
    if (!put.ok) throw new Error("put failed");
    const messy = ` ${put.code.slice(0, 3).toLowerCase()}-${put.code.slice(3)} `;
    expect(await takeSave(store, messy, "2.2.2.2")).toEqual({ ok: true, save: SAVE });
    expect(await takeSave(store, "nope", "2.2.2.2")).toEqual({ ok: false, status: "invalid" });
  });

  test("a save that's too big or isn't JSON is refused", async () => {
    const store = memoryStore();
    expect(await putSave(store, { save: JSON.stringify({ x: "a".repeat(MAX_SAVE_BYTES) }) }, "1")).toEqual({ ok: false, status: "too-big" });
    expect(await putSave(store, { save: 42 }, "2")).toEqual({ ok: false, status: "invalid" });
    expect(await putSave(store, { save: "{not json" }, "3")).toEqual({ ok: false, status: "invalid" });
    expect(await putSave(store, null, "4")).toEqual({ ok: false, status: "invalid" });
  });

  test("the 6th try in an hour from one address slows down", async () => {
    const store = memoryStore();
    for (let i = 0; i < 5; i++) expect((await takeSave(store, "ABCDEF", "9.9.9.9")).ok).toBe(false);
    expect(await takeSave(store, "ABCDEF", "9.9.9.9")).toEqual({ ok: false, status: "slow-down" });
    expect(await putSave(store, { save: SAVE }, "9.9.9.9")).toEqual({ ok: false, status: "slow-down" });
  });

  test("a code collision picks a new code", async () => {
    const store = memoryStore();
    const fixed = () => 0; // always "AAAAAA"
    expect(makeCode(fixed)).toBe("AAAAAA");
    await putSave(store, { save: SAVE }, "1", fixed);
    let n = 0;
    const second = await putSave(store, { save: SAVE }, "1", () => (n++ < 6 ? 0 : 0.5));
    expect(second.ok && second.code).not.toBe("AAAAAA");
  });
});
