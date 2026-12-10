"use client";

import { useEffect } from "react";
import { isNativeApp } from "@/lib/native";

const BG = "#0b101c";

/** In the app: match the status bar to the game's dark header and drop the splash once the game has drawn. */
export function NativeSetup() {
  useEffect(() => {
    if (!isNativeApp()) return;
    import("@capacitor/status-bar")
      .then(async ({ StatusBar, Style }) => {
        await StatusBar.setStyle({ style: Style.Dark });
        await StatusBar.setBackgroundColor({ color: BG }).catch(() => {}); // Android only
      })
      .catch(() => {});
    import("@capacitor/splash-screen").then(({ SplashScreen }) => SplashScreen.hide()).catch(() => {});
  }, []);
  return null;
}
