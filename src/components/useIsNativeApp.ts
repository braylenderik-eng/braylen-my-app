"use client";

import { useSyncExternalStore } from "react";
import { isNativeApp } from "@/lib/native";

const never = () => () => {};

/** True inside the iPhone/Android app. False while prerendering, so the static HTML always matches. */
export function useIsNativeApp() {
  return useSyncExternalStore(never, isNativeApp, () => false);
}
