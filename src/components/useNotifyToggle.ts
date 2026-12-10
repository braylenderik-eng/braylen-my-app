"use client";

import { useState } from "react";
import type { GameState } from "@/lib/game/state";
import { askPermission, notificationsOff, reschedule, setNotificationsOff } from "@/lib/notifications";

export const BLOCKED_COPY = "Notifications are off for Portal Wars in your phone's Settings. Turn them on there first.";

/** The More sheet's notifications switch (app only). It only stays On when the phone allows notifications. */
export function useNotifyToggle(state: GameState) {
  const [on, setOn] = useState(() => !notificationsOff());
  const [note, setNote] = useState("");
  const toggle = async () => {
    setNote("");
    if (on) {
      setOn(false);
      setNotificationsOff(true);
      return;
    }
    if (!(await askPermission())) {
      setNote(BLOCKED_COPY);
      return;
    }
    setOn(true);
    setNotificationsOff(false);
    await reschedule(state);
  };
  return { on, note, toggle };
}
