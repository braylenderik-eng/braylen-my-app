import { renderHook } from "@testing-library/react";
import { expect, test, vi } from "vitest";

const { buzzes } = vi.hoisted(() => ({ buzzes: [] as string[] }));
vi.mock("@/lib/native", () => ({ haptic: (k: string) => void buzzes.push(k) }));

import { useGameHaptics } from "@/components/useGameHaptics";
import { initialState, type GameState, type WeekRecap } from "@/lib/game/state";

const s0 = initialState(4);
const withGame = (s: GameState, us: number, them: number): GameState => {
  const game = { home: s.team, away: "iron", homeScore: us, awayScore: them } as unknown as NonNullable<WeekRecap["game"]>;
  return { ...s, recaps: [...s.recaps, { week: s.week, game, others: [], rankBefore: 1, rankAfter: 1, bidUpdates: [], injuryUpdates: [] }] };
};

test("a win and a signed class buzz; loading and losing don't", () => {
  const loaded = withGame(s0, 30, 10); // a win already in the save: no buzz on open
  const { rerender } = renderHook(({ s }) => useGameHaptics(s, true), { initialProps: { s: loaded } });
  expect(buzzes).toEqual([]);
  const lost = withGame(loaded, 7, 21);
  rerender({ s: lost });
  expect(buzzes).toEqual([]);
  const won = withGame(lost, 28, 14);
  rerender({ s: won });
  expect(buzzes).toEqual(["success"]);
  rerender({ s: { ...won, recruiting: won.recruiting && { ...won.recruiting, signed: true } } });
  expect(buzzes).toEqual(["success", "success"]);
});
