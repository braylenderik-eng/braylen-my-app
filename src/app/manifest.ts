import type { MetadataRoute } from "next";

/** Lets players add the game to their home screen: it opens full screen with its own icon. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Portal Wars: College Football GM",
    short_name: "Portal Wars",
    description: "Free college football GM game. Recruit, win NIL bidding wars, work the transfer portal and call the plays live.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#0b101c",
    theme_color: "#0b101c",
    categories: ["games", "sports"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
