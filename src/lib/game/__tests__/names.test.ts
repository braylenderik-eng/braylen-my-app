import { describe, expect, test } from "vitest";
import { generatedSkill, rosterFor, uniqueName, type Player } from "../roster";
import { lastName } from "../sim";
import { ALL_TEAMS } from "../season";
import * as Rec from "../recruiting";
import { initialState, reducer, seasonOver, tryLoadState, type GameState } from "../state";

const dupes = (players: Pick<Player, "name">[]) => {
  const seen = new Set<string>();
  return players.filter((p) => (seen.has(p.name) ? true : (seen.add(p.name), false))).map((p) => p.name);
};

describe("no two players on a team share a name (stats are tracked by name)", () => {
  test("a taken name gets a suffix, like a real roster", () => {
    expect(uniqueName("Zach Brooks", new Set())).toBe("Zach Brooks");
    expect(uniqueName("Zach Brooks", new Set(["Zach Brooks"]))).toBe("Zach Brooks Jr.");
    expect(uniqueName("Zach Brooks", new Set(["Zach Brooks", "Zach Brooks Jr."]))).toBe("Zach Brooks II");
  });

  test("every starting roster has unique names", () => {
    for (const team of ALL_TEAMS) for (let seed = 0; seed < 8; seed++) expect(dupes(rosterFor(team, seed))).toEqual([]);
  });

  test("other programs' depth charts have unique names", () => {
    for (const team of ALL_TEAMS) {
      const s = generatedSkill(team);
      expect(dupes([{ name: s.qb }, ...s.rb.map((name) => ({ name })), ...s.receivers, { name: s.k }, ...s.defense])).toEqual([]);
    }
  });

  test("a recruit whose name is taken signs under a unique name", () => {
    const s = initialState(4);
    const taken = s.players[0].name;
    const rec = s.recruiting!;
    const p = rec.board.find((x) => x.offered)!;
    const board = rec.board.map((x) => (x.id === p.id ? { ...x, name: taken, you: 99, them: 0 } : x));
    const r = Rec.signingDay(s.players, { ...rec, board }, s.nilBudget, s.seed);
    expect(dupes(r.players)).toEqual([]);
  });

  test("a whole dynasty (signing day, the portal, walk-ons) keeps names unique", () => {
    for (const seed of [2, 9, 31]) {
      let s: GameState = initialState(seed);
      for (let season = 0; season < 2; season++) {
        while (!seasonOver(s)) s = reducer(s, { type: "sim/week" });
        s = reducer(s, { type: "offseason/start" });
        // Bid on every affordable transfer so the portal adds players too.
        for (const t of s.offseason?.pool ?? []) s = reducer(s, { type: "offseason/bid", id: t.id });
        s = reducer(s, { type: "offseason/closePortal" });
        s = reducer(s, { type: "offseason/begin" });
        expect(dupes(s.players)).toEqual([]);
      }
    }
  });

  test("an existing save with a repeated name is repaired when it loads", () => {
    const s = initialState(6);
    const players = s.players.map((p, i) => (i === 1 ? { ...p, name: s.players[0].name } : p));
    const loaded = tryLoadState(JSON.stringify({ ...s, players }))!;
    expect(dupes(loaded.players)).toEqual([]);
    expect(loaded.players[0].name).toBe(s.players[0].name); // the first keeps his name
  });
});

describe("name suffixes read naturally", () => {
  test("a suffixed name never gets a second suffix", () => {
    expect(uniqueName("Zach Brooks Jr.", new Set(["Zach Brooks Jr."]))).toBe("Zach Brooks II");
  });
  test("play-by-play uses the family name, not the suffix", () => {
    expect(lastName("Zach Brooks Jr.")).toBe("Brooks");
    expect(lastName("Zach Brooks")).toBe("Brooks");
  });
});
