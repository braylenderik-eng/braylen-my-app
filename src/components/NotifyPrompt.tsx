"use client";

import { useState } from "react";
import { askPermission, reschedule } from "@/lib/notifications";
import { useGame } from "./GameProvider";
import { Button, Dialog } from "./ui";
import { useIsNativeApp } from "./useIsNativeApp";

export const ASKED_KEY = "portal-wars-notify-asked";

function asked() {
  try {
    return window.localStorage.getItem(ASKED_KEY) === "1";
  } catch {
    return true; // no storage: don't nag on every launch
  }
}

/** In the app, once the player has simmed a week: offer the daily heads-up. Asked once, ever. */
export function NotifyPrompt() {
  const { state, hydrated, hasSave } = useGame();
  const native = useIsNativeApp();
  const [answered, setAnswered] = useState(false);
  const played = state.recaps.length > 0 || state.history.length > 0;
  const show = native && hydrated && hasSave && played && !answered && !asked();

  const answer = async (on: boolean) => {
    try {
      window.localStorage.setItem(ASKED_KEY, "1");
    } catch {
      // Ignore: it just may ask again next time.
    }
    setAnswered(true);
    if (on && (await askPermission())) await reschedule(state);
  };

  return (
    <Dialog open={show} title="Notifications" onClose={() => answer(false)}>
      <p className="text-sm text-muted">Want a heads-up when a recruit is slipping or a rival makes a move? One notification a day, at most.</p>
      <div className="mt-5 grid grid-cols-2 gap-3">
        <Button variant="outline" onClick={() => answer(false)}>
          Not now
        </Button>
        <Button onClick={() => answer(true)}>Turn on</Button>
      </div>
    </Dialog>
  );
}
