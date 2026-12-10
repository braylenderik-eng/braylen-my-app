"use client";

import { createContext, useContext, useEffect, useReducer, useRef, type Dispatch, type ReactNode } from "react";
import { initialState, reducer, STORAGE_KEY, tryLoadState, type Action, type GameState } from "@/lib/game/state";
import { App } from "@capacitor/app";
import { Preferences } from "@capacitor/preferences";
import { track } from "@/lib/appEvents";
import { isNativeApp } from "@/lib/native";
import { reschedule } from "@/lib/notifications";
import { keepRecovered } from "@/lib/recovery";

interface Ctx {
  state: GameState;
  dispatch: Dispatch<Action>;
  hydrated: boolean;
  title: boolean; // the app just opened: show the title screen first
  hasSave: boolean; // a save exists in this browser
  closeTitle: () => void; // continue the current save
  loadFailed: boolean; // a save was found but couldn't be read; a copy is kept (see lib/recovery)
}

const GameContext = createContext<Ctx | null>(null);

type Internal = Action | { type: "@@load"; state: GameState; hasSave: boolean; failed: boolean } | { type: "@@closeTitle" };
interface Root {
  game: GameState;
  hydrated: boolean;
  title: boolean;
  hasSave: boolean;
  loadFailed: boolean;
}

function rootReducer(r: Root, a: Internal): Root {
  if (a.type === "@@load") return { game: a.state, hydrated: true, title: true, hasSave: a.hasSave, loadFailed: a.failed };
  if (a.type === "@@closeTitle") return { ...r, title: false };
  return { ...r, title: false, hasSave: true, game: reducer(r.game, a) };
}

export function GameProvider({ children }: { children: ReactNode }) {
  const [{ game: state, hydrated, title, hasSave, loadFailed }, dispatch] = useReducer(rootReducer, undefined, () => ({
    game: initialState(0),
    hydrated: false,
    title: false,
    hasSave: false,
    loadFailed: false,
  }));

  // Load the save after mount so the server render and first client render match.
  // (Before that, a fixed-seed placeholder renders hidden; loadState gives a new save a random seed.)
  useEffect(() => {
    let alive = true;
    (async () => {
      let raw: string | null = null;
      try {
        raw = window.localStorage.getItem(STORAGE_KEY);
      } catch {
        // Storage can be blocked (private mode); play without saving.
      }
      // In the app the save is also kept in app storage, which the system never clears to free space.
      if (!raw && isNativeApp()) {
        try {
          raw = (await Preferences.get({ key: STORAGE_KEY })).value;
        } catch {
          // No copy there either: a new player.
        }
      }
      if (!alive) return;
      const loaded = raw ? tryLoadState(raw) : null;
      // A save we can't read (damaged, or from a newer version) is never overwritten: keep a copy first, and
      // don't count it as a save, so nothing is written until the player starts or restores something.
      if (raw && !loaded) keepRecovered(raw);
      dispatch({ type: "@@load", state: loaded ?? initialState(), hasSave: !!loaded, failed: !!raw && !loaded });
    })();
    return () => {
      alive = false;
    };
  }, []);

  // Anonymous count of app opens (the app only; track does nothing on the website).
  useEffect(() => {
    track("app_open");
    const onShow = () => document.visibilityState === "visible" && track("app_open");
    document.addEventListener("visibilitychange", onShow);
    return () => document.removeEventListener("visibilitychange", onShow);
  }, []);

  // The app's daily reminder: re-picked whenever the week, season or offseason moves on, and again when
  // the player leaves the app (so it goes out about a day after they last played).
  const latest = useRef({ state, ready: false });
  useEffect(() => {
    latest.current = { state, ready: hydrated && hasSave };
  });
  const inOffseason = !!state.offseason;
  useEffect(() => {
    if (hydrated && hasSave) void reschedule(latest.current.state);
  }, [state.week, state.season, inOffseason, hydrated, hasSave]);
  useEffect(() => {
    if (!isNativeApp()) return;
    let handle: { remove: () => Promise<void> } | null = null;
    let gone = false;
    App.addListener("pause", () => {
      if (latest.current.ready) void reschedule(latest.current.state);
    })
      .then((h) => {
        if (gone) void h.remove();
        else handle = h;
      })
      .catch(() => {});
    return () => {
      gone = true;
      handle?.remove().catch(() => {});
    };
  }, []);

  useEffect(() => {
    if (!hydrated || !hasSave) return;
    const raw = JSON.stringify(state);
    try {
      window.localStorage.setItem(STORAGE_KEY, raw);
    } catch {
      // Ignore quota or privacy errors.
    }
    if (isNativeApp()) Preferences.set({ key: STORAGE_KEY, value: raw }).catch(() => {});
  }, [state, hydrated, hasSave]);

  return <GameContext.Provider value={{ state, dispatch: dispatch as Dispatch<Action>, hydrated, title, hasSave, closeTitle: () => dispatch({ type: "@@closeTitle" }), loadFailed }}>{children}</GameContext.Provider>;
}

export function useGame() {
  const ctx = useContext(GameContext);
  if (!ctx) throw new Error("useGame must be used inside <GameProvider>");
  return ctx;
}
