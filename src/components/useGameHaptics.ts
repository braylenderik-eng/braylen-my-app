"use client";

import { useEffect, useRef } from "react";
import type { GameState } from "@/lib/game/state";
import { haptic } from "@/lib/native";

/** In the app: a success buzz when a simmed game is a win, and when Signing Day signs the class. */
export function useGameHaptics(state: GameState, ready: boolean) {
  const last = useRef<{ recaps: number; signed: boolean } | null>(null);
  useEffect(() => {
    const now = { recaps: state.recaps.length, signed: !!state.recruiting?.signed };
    const was = last.current;
    last.current = ready ? now : null;
    if (!ready || !was) return; // first look after loading: nothing new happened
    const recap = now.recaps > was.recaps ? state.recaps[state.recaps.length - 1] : null;
    const g = recap?.game;
    const won = !!g && (g.home === state.team ? g.homeScore > g.awayScore : g.awayScore > g.homeScore);
    if (won || (now.signed && !was.signed)) haptic("success");
  }, [state, ready]);
}
