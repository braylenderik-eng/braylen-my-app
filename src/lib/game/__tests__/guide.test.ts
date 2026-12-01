import { describe, expect, test } from "vitest";
import { ALL_TEAMS } from "../season";
import { guideProgress } from "../guide";
import { offerAmount } from "../negotiation";
import { initialState, loadState, reducer, type GameState } from "../state";
import type { CoachProfile } from "../program";

const coach = { name: "Ray Dalton", almaMater: "Somewhere State", offense: "airraid", defense: "attacking" } as CoachProfile;
const fresh = () => reducer(initialState(3), { type: "dynasty/create", coach, team: ALL_TEAMS[5], seed: 9 });
const progress = (s: GameState) => guideProgress(s.guide, s.recaps.length);

describe("first-week guide", () => {
  test("a new dynasty starts the guide; old saves without one never see it", () => {
    expect(progress(fresh())).toMatchObject({ active: true, done: 0, total: 4 });
    const old = { ...initialState(4) } as GameState;
    delete old.guide;
    const loaded = loadState(JSON.stringify(old));
    expect(progress(loaded).active).toBe(false);
  });

  test("steps tick off as you do them, and the guide can be hidden", () => {
    let s = fresh();
    s = reducer(s, { type: "guide/seen", step: "roster" });
    s = reducer(s, { type: "guide/seen", step: "plan" });
    expect(reducer(s, { type: "guide/seen", step: "plan" })).toBe(s); // already done
    // A lowball he counters doesn't count; a real offer does.
    const p = s.recruiting!.board.find((x) => !x.offered)!;
    const cold = { ...s, recruiting: { ...s.recruiting!, board: s.recruiting!.board.map((x) => (x.id === p.id ? { ...x, you: 10, them: 80 } : x)) } };
    expect(progress(reducer(cold, { type: "recruit/offer", id: p.id, amount: offerAmount(p.ask, 0.9) })).steps[2].done).toBe(false);
    s = reducer(s, { type: "recruit/offer", id: p.id });
    expect(progress(s).done).toBe(3);
    s = reducer(s, { type: "sim/week" });
    expect(progress(s)).toMatchObject({ done: 4, complete: true });
    s = reducer(s, { type: "guide/hide" });
    expect(progress(s).active).toBe(false);
  });
});
