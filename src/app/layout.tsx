import type { Metadata, Viewport } from "next";
import { Inter, Oswald } from "next/font/google";
import { AppShell } from "@/components/AppShell";
import { GameProvider } from "@/components/GameProvider";
import "./globals.css";

const body = Inter({ variable: "--font-body", subsets: ["latin"] });
const display = Oswald({ variable: "--font-display", subsets: ["latin"] });

const SITE = process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "https://portal-wars-wip.vercel.app";
const DESCRIPTION = "Free college football GM game. Recruit through Signing Day, win NIL bidding wars, work the transfer portal and call the plays live. Plays in your browser.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: "Portal Wars: College Football GM",
  description: DESCRIPTION,
  applicationName: "Portal Wars",
  openGraph: { type: "website", siteName: "Portal Wars", title: "Portal Wars: College Football GM", description: DESCRIPTION, url: "/" },
  twitter: { card: "summary_large_image", title: "Portal Wars: College Football GM", description: DESCRIPTION },
  // Added to an iPhone home screen, it opens full screen like an app.
  appleWebApp: { capable: true, title: "Portal Wars", statusBarStyle: "black" },
};

export const viewport: Viewport = {
  themeColor: "#0b101c",
  viewportFit: "cover", // the bottom tab bar pads itself for the home indicator
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${body.variable} ${display.variable} h-full antialiased`}>
      <body className="min-h-full">
        <GameProvider>
          <AppShell>{children}</AppShell>
        </GameProvider>
      </body>
    </html>
  );
}
