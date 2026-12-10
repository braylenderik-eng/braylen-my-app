// Small helpers for running inside the iPhone/Android app (Capacitor) as well as on the website.
import { Capacitor } from "@capacitor/core";

/** The live site. The app is a static copy of the game, so its server calls go here. */
export const SITE_ORIGIN = "https://playportalwars.com";

export function isNativeApp(): boolean {
  if (typeof window === "undefined") return false;
  return Capacitor.isNativePlatform();
}

export function apiUrl(path: `/api/${string}`): string {
  return isNativeApp() ? SITE_ORIGIN + path : path;
}
