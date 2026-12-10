import { describe, expect, test } from "vitest";
import { FINAL_WEEK } from "../data";
import type { Scenario } from "../events";
import * as L from "../league";
import { candidates, markSent, pickNotification, RULE_ORDER, type SentLog } from "../notify";
import type { CoachProfile } from "../program";
import type { Prospect } from "../recruiting";
import { ALL_TEAMS } from "../season";
import { createDynasty, type GameState } from "../state";

const COACH = { name: "Bot", almaMater: "Test", offense: "spread", defense: "attacking" } as CoachProfile;
const team = ALL_TEAMS.find((id) => id !== "stallions")!;

/** A fresh dynasty with nothing that would notify: no open decisions, no points to spend on visits. */
function quiet(): GameState {
  const s = createDynasty(COACH, team, 7);
  return { ...s, scenarios: { open: [], log: [] }, recruiting: s.recruiting && { ...s.recruiting, points: 0 } };
}

const scenario = (kind: Scenario["kind"]): Scenario => ({
  id: `sc-${kind}`,
  kind,
  week: 3,
  deadline: 3,
  title: "A rival is trying to flip your commit",
  body: "",
  options: [{ id: "a", label: "A", detail: "" }],
  defaultOption: "a",
});

/** Replace the first open 4-star on the board with the given fields. */
function withProspect(s: GameState, patch: Partial<Prospect>): [GameState, Prospect] {
  const rec = s.recruiting!;
  const i = rec.board.findIndex((p) => p.status === "open" && p.stars >= 4);
  const p = { ...rec.board[i], ...patch };
  const board = rec.board.map((x, j) => (j === i ? p : x));
  return [{ ...s, recruiting: { ...rec, board } }, p];
}

/** you/them that give roughly the wanted commit chance with no money edge. */
const leaning = (chancePct: number) => {
  const gap = -7 * Math.log(100 / chancePct - 1); // you - them
  return { you: 50 + Math.round(gap), them: 50 };
};

describe("notification rules", () => {
  test("RULE_ORDER puts decisions first and the draft last", () => {
    expect(RULE_ORDER[0]).toBe("decision:flip");
    expect(RULE_ORDER.at(-1)).toBe("draft:declare");
  });

  test("pickNotification returns the open flip decision before an outbid alert", () => {
    const [s0] = withProspect(quiet(), { offered: true, offerAmt: 100_000, rivalOffer: 150_000, ...leaning(80), visited: true });
    const s = { ...s0, scenarios: { open: [scenario("flip")], log: [] } };
    expect(candidates(s).map((n) => n.rule)).toContain("recruit:outbid");
    const n = pickNotification(s, {})!;
    expect(n.rule).toBe("decision:flip");
    expect(n.screen).toBe("/");
  });

  test("slipping fires once, then again only after a 15-point drop", () => {
    const [s45] = withProspect(quiet(), { offered: true, visited: true, offerAmt: 100, rivalOffer: 100, ...leaning(45) });
    const first = pickNotification(s45, {})!;
    expect(first.rule).toBe("recruit:slipping");
    expect(first.screen).toBe("/recruiting");
    const sent: SentLog = markSent({}, first);
    expect(pickNotification(s45, sent)).toBeNull();
    const [s29] = withProspect(quiet(), { offered: true, visited: true, offerAmt: 100, rivalOffer: 100, ...leaning(29) });
    const again = pickNotification(s29, sent)!;
    expect(again.rule).toBe("recruit:slipping");
    expect(again.key).toBe(first.key);
  });

  test("outbid fires again only when the rival raises again", () => {
    const [s1] = withProspect(quiet(), { offered: true, visited: true, offerAmt: 100_000, rivalOffer: 120_000, ...leaning(80) });
    const n1 = pickNotification(s1, {})!;
    expect(n1.rule).toBe("recruit:outbid");
    const sent = markSent({}, n1);
    expect(pickNotification(s1, sent)).toBeNull();
    const [s2] = withProspect(quiet(), { offered: true, visited: true, offerAmt: 100_000, rivalOffer: 140_000, ...leaning(80) });
    expect(pickNotification(s2, sent)?.rule).toBe("recruit:outbid");
  });

  test('rivalry copy never says "the The"', () => {
    const base = quiet();
    const r = L.rivalryOf(base.rivalries, base.team)!;
    expect(r).toBeTruthy();
    const opp = r.a === base.team ? r.b : r.a;
    const week = Number(
      Object.entries(base.schedule).find(([w, fx]) => Number(w) <= FINAL_WEEK && fx.some((f) => (f.home === base.team && f.away === opp) || (f.away === base.team && f.home === opp)))![0],
    );
    const n = candidates({ ...base, week }).find((x) => x.rule === "game:rivalry")!;
    expect(n).toBeTruthy();
    expect(n.screen).toBe("/sim");
    expect(n.body).toContain(r.trophy);
    expect(n.body).not.toMatch(/the The/);
  });

  test("no recruiting board, offseason, fired coach, season over never throws", () => {
    const base = quiet();
    const off = {
      phase: "portal",
      departures: [],
      pool: [{ id: "t1", name: "Sam Hill", from: base.team, pos: "QB", yr: "Jr", ovr: 80, pot: 85, ask: 100 }],
      bids: [],
      log: [],
    } as unknown as NonNullable<GameState["offseason"]>;
    const s = { ...base, recruiting: null, offseason: off, week: 99 };
    expect(pickNotification(s, {})?.rule).toBe("portal:open");
    expect(pickNotification(s, {})?.screen).toBe("/portal");

    const fired = { ...s, career: { ...base.career!, status: "fired" as const, offers: [] } };
    expect(pickNotification(fired, {})?.rule).toBe("career:fired");
    expect(pickNotification(fired, {})?.screen).toBe("/coach");

    expect(pickNotification({ ...base, recruiting: null }, {})).toBeNull();
    expect(pickNotification(base, {})).toBeNull();
  });

  test("starter injuries are never notices", () => {
    const base = quiet();
    const pos = Object.keys(base.depth)[0] as keyof GameState["depth"];
    const starter = base.depth[pos][0];
    const s = { ...base, injuries: { [starter]: { desc: "ankle", status: "out" as const, weeks: 3 } } };
    expect(pickNotification(s, {})).toBeNull();
  });
});
