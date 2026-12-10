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

// Native touches. Each is a no-op on the website and never throws.
// The plugins load on first use (once each), so the website never downloads them.
let hapticsPlugin: Promise<typeof import("@capacitor/haptics")> | null = null;
let browserPlugin: Promise<typeof import("@capacitor/browser")> | null = null;

/** A small buzz: "success" for a win or a signed class, "light" for a touchdown. */
export function haptic(kind: "light" | "success"): void {
  if (!isNativeApp()) return;
  (hapticsPlugin ??= import("@capacitor/haptics"))
    .then(({ Haptics, ImpactStyle, NotificationType }) =>
      kind === "success" ? Haptics.notification({ type: NotificationType.Success }) : Haptics.impact({ style: ImpactStyle.Light }),
    )
    .catch(() => {});
}

/** Open an outside link: the in-app browser in the app, a new tab on the website. */
export function openExternal(url: string): void {
  if (!isNativeApp()) {
    window.open(url, "_blank", "noopener,noreferrer");
    return;
  }
  (browserPlugin ??= import("@capacitor/browser")).then(({ Browser }) => Browser.open({ url })).catch(() => {});
}

/** Hand a text file to the share sheet (Save to Files, AirDrop, email…). */
export async function shareFile(name: string, text: string): Promise<void> {
  const [{ Filesystem, Directory, Encoding }, { Share }] = await Promise.all([import("@capacitor/filesystem"), import("@capacitor/share")]);
  const { uri } = await Filesystem.writeFile({ path: name, data: text, directory: Directory.Cache, encoding: Encoding.UTF8 });
  await Share.share({ title: name, files: [uri] });
}

/** For an outside <a target="_blank">: in the app, open it in the in-app browser instead of leaving the game. */
export function externalLinkClick(e: { preventDefault(): void }, url: string): void {
  if (!isNativeApp()) return;
  e.preventDefault();
  openExternal(url);
}
